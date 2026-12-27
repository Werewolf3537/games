(() => {
  const CFG = window.loadGameConfig();
  const FOV = 75;
  const glCvs = document.getElementById('gl-canvas');
  const cvs = document.getElementById('game-canvas'), ctx = cvs.getContext('2d');
  let W = innerWidth, H = innerHeight, lon = 0, lat = 0, aimX = 0, aimY = 0;
  let isDown = false, aimPointerId = null, px = 0, py = 0, score = 0, combo = 1, timeLeft = CFG.roundTime;
  let ammo = CFG.maxAmmo, reloading = false, reloadStart = 0, playing = false;
  let viewMode = localStorage.getItem('view_mode') || '3d';
  let lockTarget = null, lockTime = 0, lastFrame = 0, spawnTimer = 0;
  let shake = 0, emptyBeepCd = 0, hitFlashTimer = 0, clocksSpawned = 0, clockCheckTimer = 0, bossBonusScore = 0;
  let shotsCount = 0, killNormal = 0, killAngry = 0, killBoss = 0;
  let rageMode = false, rageBannerTimer = 0, rageShakeTimer = 0, testMode = false;
  let berserkCharge = 0, berserkTimer = 0;
  let roundElapsed = 0, powerArgsTimer = 0, powerArgsUsed = false, powerBannerTimer = 0;
  let lastGlLon = 999, lastGlLat = 999, lastSecDisp = -1;
  let tutMode = false, tutStep = 0;
  let glState = null, challengeGoal = 0;

  const urlParams = new URLSearchParams(location.search);
  if (urlParams.get('reset') === '1') {
    localStorage.removeItem('office_save');
    localStorage.removeItem('office_game_cfg');
  }

  // Читаем вызов от друга из URL (?challenge=beat_4800) или из start_param MAX
  const rawChal = urlParams.get('challenge')
    || window.WebApp?.initDataUnsafe?.start_param || '';
  const mChal = rawChal.match(/beat_(\d+)/);
  if (mChal) challengeGoal = parseInt(mChal[1], 10) || 0;

  // Сохраняемый профиль игрока в кэше браузера
  let save = Object.assign({
    uid: 'u_' + Math.random().toString(36).slice(2, 10),
    name: 'Сотрудник_' + Math.floor(100 + Math.random() * 899),
    totalXp: 0, wallet: 0, unlockedLvl: 1,
    selLvl: 1, survivalUnlocked: false, skillFactor: 1.0, nextGoal: 150,
    sens3d: 100, sens2d: 100,
    upg: { dmg: 1, reload: 1, fire: 1 }
  }, JSON.parse(localStorage.getItem('office_save') || 'null') || {});
  if (!save.unlockedLvl) save.unlockedLvl = save.unlockedByDiff?.[0] || 1;
  if (save.survivalUnlocked && save.unlockedLvl < 6) save.unlockedLvl = 6;
  if (save.selLvl === 'survival') save.selLvl = save.unlockedLvl || 6;
  if (!save.skillFactor) save.skillFactor = 1.0;
  if (!save.hpAdapt) save.hpAdapt = 1.0;
  if (!save.spdAdapt) save.spdAdapt = 1.0;
  if (!save.failStreak) save.failStreak = 0;
  if (!save.winStreak) save.winStreak = 0;
  if (!save.nextGoal) save.nextGoal = save.nextGoalByDiff?.[0] || 150;
  if (!save.sens3d || save.sens3d < 80 || save.sens3d > 120) save.sens3d = 100;
  if (!save.sens2d || save.sens2d < 80 || save.sens2d > 120 || save.sens2dVer !== 2) {
    save.sens2d = 100;
    save.sens2dVer = 2;
  }
  let onlineTop = [];
  const targets = [], particles = [], popups = [];
  let panoHolder = GameAssets.loadPano(CFG, viewMode, () => {
    if (glState && glState.upload) glState.upload();
  });
  let spriteBank = GameAssets.loadTargets(CFG);

  function reloadAssets(freshTheme = false) {
    if (freshTheme && GameAssets.randomizeSession) GameAssets.randomizeSession();
    lastGlLon = 999; lastGlLat = 999;
    panoHolder = GameAssets.loadPano(CFG, viewMode, () => {
      lastGlLon = 999; lastGlLat = 999;
      if (glState && glState.upload) glState.upload();
    });
    if (glState && glState.upload) glState.upload();
    spriteBank = GameAssets.loadTargets(CFG);
  }
  const $ = id => document.getElementById(id);
  const normLon = a => ((a % 360) + 360) % 360;
  const diffLon = (a, b) => ((a - b + 540) % 360) - 180;
  const rad = d => d * Math.PI / 180;
  const saveState = () => localStorage.setItem('office_save', JSON.stringify(save));
  const getLvlNum = () => Math.max(1, parseInt(save.selLvl, 10) || 1);
  const hasBonusFeatures = () => !testMode && !tutMode && getLvlNum() >= 6;

  function applyDeviceUI() {
    const isMob = innerWidth <= 900;
    const u = isMob ? CFG.ui.mobile : CFG.ui.desktop;
    const r = document.documentElement.style;
    const acc = CFG.accentColor || '#00f5d4';
    r.setProperty('--accent', acc);
    r.setProperty('--ch-size', u.crosshair + 'px');
    r.setProperty('--timer-size', u.timer + 'px');
    r.setProperty('--score-size', u.score + 'px');
    r.setProperty('--ammo-scale', u.ammoScale);
    $('modal-title').style.color = acc;
    return u;
  }

  window.addEventListener('message', e => {
    if (e.data?.type === 'LIVE_CFG' && e.data.cfg) {
      Object.assign(CFG, e.data.cfg);
      localStorage.setItem('office_game_cfg', JSON.stringify(CFG));
      applyDeviceUI();
      reloadAssets();
      renderMenu();
      updateGoalUI();
      if (!playing) { timeLeft = CFG.roundTime; updateHUD(); }
    }
  });

  function initWebGL() {
    const gl = glCvs.getContext('webgl');
    if (!gl) return;
    const vs = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;
    const fs = `precision mediump float;
      uniform sampler2D tex;uniform vec2 res,rot;uniform float tanFov;
      void main(){
        vec2 uv=(gl_FragCoord.xy/res)*2.-1.;
        vec3 d=normalize(vec3(uv.x*tanFov*(res.x/res.y),uv.y*tanFov,1.));
        float cp=cos(rot.y),sp=sin(rot.y);
        d=vec3(d.x,d.y*cp+d.z*sp,-d.y*sp+d.z*cp);
        float ct=cos(rot.x),st=sin(rot.x);
        d=vec3(d.x*ct+d.z*st,d.y,-d.x*st+d.z*ct);
        float u=fract(atan(d.x,d.z)/6.2831853+0.5);
        float v=clamp(0.5-asin(clamp(d.y,-0.999,0.999))/3.1415926,0.,1.);
        gl_FragColor=texture2D(tex,vec2(u,v));
      }`;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr); gl.useProgram(pr);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const upload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, panoHolder.img);
    };
    upload();
    glState = { gl, upload, res: gl.getUniformLocation(pr, 'res'), rot: gl.getUniformLocation(pr, 'rot'), tanFov: gl.getUniformLocation(pr, 'tanFov') };
  }
  function lockMaxSheet() {
    const wa = window.WebApp;
    if (wa) {
      wa.ready?.();
      wa.expand?.();
      wa.disableVerticalSwipes?.();
      wa.enableClosingConfirmation?.();
    }
    const trap = $('ios-scroll-trap');
    if (trap && trap.scrollTop < 1) trap.scrollTop = 2;
  }

  function applyMaxUser() {
    const u = window.WebApp?.initDataUnsafe?.user || window.parent?.WebApp?.initDataUnsafe?.user;
    if (!u) return false;
    let updated = false;
    if (u.id && save.uid !== 'max_' + u.id) {
      save.uid = 'max_' + u.id;
      updated = true;
    }
    const rawNick = u.username ? ('@' + String(u.username).replace(/^@/, '')) : (u.first_name || '');
    const maxName = rawNick.trim();
    if (maxName && !localStorage.getItem('office_name_custom') && save.name !== maxName.slice(0, 14)) {
      save.name = maxName.slice(0, 14);
      updated = true;
    }
    if (updated) saveState();
    return updated;
  }

  function init() {
    lockMaxSheet();
    applyMaxUser();
    saveState();
    initWebGL(); resize(); setupControls(); setupUI();
    renderMenu(); renderAmmo();
    const wakeAudio = () => { if (!document.hidden) GameSFX.unlock(); };
    document.addEventListener('visibilitychange', wakeAudio);
    window.addEventListener('pageshow', wakeAudio);
    window.addEventListener('focus', wakeAudio);
    syncLeaderboard(0);
    let maxPoll = 0;
    const maxTimer = setInterval(() => {
      maxPoll++;
      if (applyMaxUser()) {
        renderMenu();
        syncLeaderboard(0);
        clearInterval(maxTimer);
      } else if (maxPoll >= 16) {
        clearInterval(maxTimer);
      }
    }, 250);
    requestAnimationFrame(loop);
  }


  function resize() {
    W = cvs.width = innerWidth;
    H = cvs.height = innerHeight;
    const glScale = Math.min(1.5, window.devicePixelRatio || 1) / (window.devicePixelRatio || 1);
    glCvs.width = Math.round(W * glScale);
    glCvs.height = Math.round(H * glScale);
    applyDeviceUI();
    if (glState) glState.gl.viewport(0, 0, glCvs.width, glCvs.height);
  }

  function getPlayerDmg() {
    const dLvl = save.upg.dmg || 1;
    const base = 10 * Math.pow(dLvl, 1.38);
    return powerArgsTimer > 0 ? base * 2 : base;
  }

  function getCurLvl() {
    if (testMode) return { id: 1, baseHp: 10, speedMult: 0.78, scoreMult: 1, zeroChance: 0.1 };
    const lvlNum = getLvlNum();
    const hpAdapt = save.hpAdapt || 1.0;
    const spdAdapt = save.spdAdapt || 1.0;
    // Пилообразная кривая: базовый рост HP + пик сложности (+32%) на каждом 5-м уровне
    const waveSpike = (lvlNum > 1 && lvlNum % 5 === 0) ? 1.32 : 1.0;
    const lvlHp = (10 + Math.pow(lvlNum - 1, 1.34) * 5.2) * waveSpike * hpAdapt;
    const lvlSpd = 0.78 * Math.pow(1.008, lvlNum - 1) * spdAdapt;
    return {
      id: lvlNum,
      baseHp: Math.max(10, Math.round(lvlHp)),
      speedMult: Math.max(0.55, Math.min(1.65, +lvlSpd.toFixed(3))),
      scoreMult: +(1 + (lvlNum - 1) * 0.1).toFixed(2),
      zeroChance: Math.min(0.22, 0.11 + (lvlNum - 1) * 0.007)
    };
  }

  function getReloadMs() { return Math.max(450, CFG.baseReloadMs * Math.pow(0.88, (save.upg.reload || 1) - 1)); }
  function getLockMs() {
    const base = Math.max(45, CFG.baseLockMs * Math.pow(0.9, (save.upg.fire || 1) - 1));
    return berserkTimer > 0 ? Math.max(35, base * 0.6) : base;
  }
  function getGoalScore() {
    const lvlNum = getLvlNum();
    const stepGoal = 150 + (lvlNum - 1) * 145;
    if (lvlNum === (save.unlockedLvl || 1)) {
      return Math.max(stepGoal, save.nextGoal || 150);
    }
    return stepGoal;
  }
  function updateGoalUI() {
    if (tutMode) { $('goal-wrap').innerHTML = 'Режим: <b>🎓 Стажировка</b>'; return; }
    if (testMode) { $('goal-wrap').innerHTML = 'Режим: <b>🎯 Тест управления</b>'; return; }
    const lvlNum = getLvlNum();
    $('goal-wrap').innerHTML = `Ур. <b>${lvlNum}</b> · До Аврала: <b id="goal-score">${getGoalScore()}</b>`;
  }
  function updateBerserkUI() {
    const active = berserkTimer > 0;
    document.body.classList.toggle('berserk-active', active);
    const pct = active ? Math.round((berserkTimer / 5) * 100) : Math.round(berserkCharge);
    if ($('berserk-fill')) $('berserk-fill').style.width = Math.max(0, Math.min(100, pct)) + '%';
    if ($('berserk-lbl')) {
      $('berserk-lbl').textContent = active
        ? `🔥 ДЕДЛАЙН ${berserkTimer.toFixed(1)}с (∞ КОФЕ · x2)`
        : `🔥 ДЕДЛАЙН ${pct}%`;
    }
  }

  // Симуляция активности списка ботов по диапазону очков [minScore..maxScore]
  function updateBotProgress() {
    const bCfg = CFG.bots || { runsPerDay: 0, list: [] };
    const list = bCfg.list || [];
    if (!list.length) return [];

    const now = Date.now();
    save.botsXp = save.botsXp || {};
    if (!save.botLastTick) {
      save.botLastTick = now;
      list.forEach(b => {
        if (!save.botsXp[b.id]) save.botsXp[b.id] = Math.round((b.minScore + b.maxScore) / 2);
      });
      saveState();
    }

    const runsPerDay = Math.max(0, Number(bCfg.runsPerDay) || 0);
    if (runsPerDay > 0) {
      const intervalMs = 86400000 / runsPerDay;
      const elapsed = now - save.botLastTick;
      const runs = Math.floor(elapsed / intervalMs);
      if (runs > 0) {
        const capped = Math.min(runs, 15);
        list.forEach(b => {
          const mn = Number(b.minScore) || 1000, mx = Math.max(mn, Number(b.maxScore) || 2500);
          let cur = save.botsXp[b.id] || mn;
          for (let i = 0; i < capped; i++) cur += Math.round(mn + Math.random() * (mx - mn));
          save.botsXp[b.id] = cur;
        });
        save.botLastTick += runs * intervalMs;
        saveState();
      }
    }
    return list.map(b => ({ id: b.id, name: b.name, xp: save.botsXp[b.id] || b.minScore }));
  }

  function renderMenu() {
    const botsList = updateBotProgress();
    $('modal-title').textContent = CFG.gameTitle || 'OFFICE RUSH';
    if ($('btn-mode-pill')) $('btn-mode-pill').textContent = viewMode.toUpperCase();
    $('player-name').value = save.name;
    $('wallet-pts').textContent = save.wallet;

    const lGrid = $('lvl-grid'); lGrid.innerHTML = '';
    const maxUnlocked = Math.max(1, save.unlockedLvl || 1);
    // Всегда 2 строки по 3 уровня: 1..6, при прохождении 6-го сдвигается на 4..9, далее 7..12 и т.д.
    const startLvl = maxUnlocked <= 6 ? 1 : (1 + Math.floor((maxUnlocked - 4) / 3) * 3);
    for (let id = startLvl; id < startLvl + 6; id++) {
      const b = document.createElement('button');
      const locked = id > maxUnlocked;
      b.innerHTML = `${locked ? '🔒 ' : ''}Уровень ${id}`;
      b.disabled = locked;
      b.classList.toggle('active', id === getLvlNum());
      b.onclick = () => { save.selLvl = id; saveState(); renderMenu(); };
      lGrid.appendChild(b);
    }
    $('btn-start').textContent = `СТАРТ: УРОВЕНЬ ${getLvlNum()}`;
    $('btn-challenge').onclick = () => shareChallenge(save.totalXp || 0);

    // Бесконечная прокачка оружия (в стиле Diablo)
    const uList = $('upg-list'); uList.innerHTML = '';
    Object.entries(CFG.upgrades).forEach(([key, u]) => {
      const cur = save.upg[key] || 1;
      const multPrice = (key === 'fire' ? 3.0 : 1.5) * 1.5;
      const cost = Math.round((u.baseCost * 1.35 + u.stepCost * 1.15 * (cur - 1) * (1 + (cur - 1) * 0.14)) * multPrice);
      const row = document.createElement('div'); row.className = 'upg-item';
      row.innerHTML = `<span>${u.name} (Ур. ${cur})</span>`;
      const btn = document.createElement('button');
      btn.textContent = `${cost} оч.`;
      btn.disabled = save.wallet < cost;
      btn.onclick = () => {
        if (save.wallet >= cost) {
          save.wallet -= cost; save.upg[key] = cur + 1;
          GameSFX.bonus(); saveState(); renderMenu();
        }
      };
      row.appendChild(btn); uList.appendChild(row);
    });

    // Таблица лидеров (онлайн-игроки из Яндекс + текущий игрок + все активные боты)
    const map = new Map();
    onlineTop.forEach(p => map.set(p.id, { name: p.name, xp: p.xp, surv: p.surv || 0, me: p.id === save.uid }));
    const prevMe = map.get(save.uid);
    map.set(save.uid, {
      name: save.name,
      xp: Math.max(save.totalXp, prevMe?.xp || 0),
      surv: Math.max(save.bestSurvSec || 0, prevMe?.surv || 0),
      me: true
    });
    botsList.forEach(b => map.set(b.id, { name: b.name, xp: b.xp, surv: 0, me: false }));

    const rows = Array.from(map.values()).sort((a, b) => b.xp - a.xp).slice(0, 15);
    const lb = $('lb-list'); lb.innerHTML = '';
    rows.forEach((r, idx) => {
      const d = document.createElement('div');
      d.className = 'lb-row' + (r.me ? ' me' : '');
      const survTxt = r.surv > 0 ? ` · ⏳${r.surv}с` : '';
      d.innerHTML = `<span>#${idx + 1} ${r.name}</span><b>${r.xp.toLocaleString('ru-RU')} оч.${survTxt}</b>`;
      lb.appendChild(d);
    });
  }

  function setupUI() {
    $('player-name').onchange = () => {
      const v = $('player-name').value.trim().slice(0, 14);
      if (!v) { $('player-name').value = save.name; return; }
      save.name = v;
      localStorage.setItem('office_name_custom', '1');
      saveState();
      renderMenu();
      syncLeaderboard(0);
    };
    if ($('btn-open-fb')) $('btn-open-fb').onclick = () => $('fb-modal').classList.remove('hidden');
    if ($('btn-close-fb')) $('btn-close-fb').onclick = () => $('fb-modal').classList.add('hidden');
    if ($('btn-send-fb')) {
      $('btn-send-fb').onclick = async () => {
        const txt = ($('in-fb-text')?.value || '').trim();
        if (!txt) return;
        const uMax = window.WebApp?.initDataUnsafe?.user || window.parent?.WebApp?.initDataUnsafe?.user || {};
        const contact = ($('in-fb-contact')?.value || '').trim() || (uMax.username ? '@' + uMax.username : '');
        const btn = $('btn-send-fb');
        btn.disabled = true; btn.textContent = 'ОТПРАВКА...';
        try {
          await fetch(CFG.leaderboardUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'feedback',
              gameId: CFG.maxBot?.gameId || 'office',
              userId: save.uid,
              name: save.name,
              contact,
              text: txt
            })
          });
          $('in-fb-text').value = '';
          if ($('in-fb-contact')) $('in-fb-contact').value = '';
          $('fb-modal').classList.add('hidden');
          alert('Спасибо! Сообщение отправлено разработчику.');
        } catch (e) {
          alert('Не удалось отправить сообщение. Попробуйте позже.');
        } finally {
          btn.disabled = false; btn.textContent = 'ОТПРАВИТЬ';
        }
      };
    }
    const box = $('ammo-box'), savedPos = localStorage.getItem('ammo_pos') || 'pos-right';
    box.className = savedPos;
    document.querySelectorAll('#pos-grid button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.pos === savedPos);
      btn.onclick = () => {
        document.querySelectorAll('#pos-grid button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); box.className = btn.dataset.pos;
        localStorage.setItem('ammo_pos', btn.dataset.pos);
      };
    });
    const setViewMode = m => {
      viewMode = m;
      localStorage.setItem('view_mode', viewMode);
      document.querySelectorAll('#mode-grid button').forEach(b => b.classList.toggle('active', b.dataset.mode === viewMode));
      if ($('btn-mode-pill')) $('btn-mode-pill').textContent = viewMode.toUpperCase();
      reloadAssets();
    };
    document.querySelectorAll('#mode-grid button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === viewMode);
      btn.onclick = () => setViewMode(btn.dataset.mode);
    });
    if ($('btn-mode-pill')) {
      $('btn-mode-pill').onclick = () => setViewMode(viewMode === '3d' ? '2d' : '3d');
    }
    if ($('btn-open-ctrl')) $('btn-open-ctrl').onclick = () => $('ctrl-modal').classList.remove('hidden');
    if ($('btn-close-ctrl')) $('btn-close-ctrl').onclick = () => $('ctrl-modal').classList.add('hidden');
    if ($('btn-reset-progress')) {
      let resetConfirmTimer = null;
      $('btn-reset-progress').onclick = () => {
        const btn = $('btn-reset-progress');
        if (!btn.dataset.armed) {
          btn.dataset.armed = '1';
          btn.textContent = '⚠️ ТОЧНО СБРОСИТЬ? НАЖМИТЕ ЕЩЁ РАЗ';
          btn.style.background = '#ff2a55';
          btn.style.color = '#fff';
          clearTimeout(resetConfirmTimer);
          resetConfirmTimer = setTimeout(() => {
            delete btn.dataset.armed;
            btn.textContent = '🗑 Сбросить весь прогресс в 0';
            btn.style.background = 'rgba(255,42,85,0.16)';
            btn.style.color = '#ff6b8b';
          }, 3500);
          return;
        }
        clearTimeout(resetConfirmTimer);
        delete btn.dataset.armed;
        btn.textContent = '🗑 Сбросить весь прогресс в 0';
        btn.style.background = 'rgba(255,42,85,0.16)';
        btn.style.color = '#ff6b8b';

        save.totalXp = 0;
        save.wallet = 0;
        save.unlockedLvl = 1;
        save.selLvl = 1;
        save.survivalUnlocked = false;
        save.nextGoal = 150;
        save.skillFactor = 1.0;
        save.hpAdapt = 1.0;
        save.spdAdapt = 1.0;
        save.failStreak = 0;
        save.winStreak = 0;
        save.tutorialDone = false;
        save.upg = { dmg: 1, reload: 1, fire: 1 };
        saveState();
        onlineTop = onlineTop.map(p => p.id === save.uid ? Object.assign({}, p, { xp: 0, surv: 0 }) : p);
        if (CFG.leaderboardUrl) {
          fetch(CFG.leaderboardUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'user_reset',
              gameId: CFG.maxBot?.gameId || 'office',
              userId: save.uid
            })
          }).then(r => r.json()).then(d => {
            if (Array.isArray(d.top)) onlineTop = d.top;
            renderMenu();
          }).catch(() => {});
        }
        $('ctrl-modal').classList.add('hidden');
        renderMenu();
      };
    }
    if ($('btn-tut-ctrl')) {
      $('btn-tut-ctrl').onclick = () => {
        GameSFX.unlock();
        $('ctrl-modal').classList.add('hidden');
        startTutorial();
      };
    }
    if ($('btn-skip-tut')) {
      $('btn-skip-tut').onclick = () => finishTutorial(true);
    }
    if ($('btn-tut-play')) {
      $('btn-tut-play').onclick = () => finishTutorial(true);
    }
    if ($('btn-tut-menu')) {
      $('btn-tut-menu').onclick = () => finishTutorial(false);
    }

    if ($('btn-test-ctrl')) {
      $('btn-test-ctrl').onclick = () => {
        GameSFX.unlock();
        $('ctrl-modal').classList.add('hidden');
        startGame(true);
      };
    }
    if ($('btn-exit-test')) {
      $('btn-exit-test').onclick = () => {
        playing = false; testMode = false; document.body.style.cursor = '';
        $('btn-exit-test').classList.add('hidden');
        renderMenu();
        $('overlay').classList.remove('hidden');
        $('ctrl-modal').classList.remove('hidden');
      };
    }
    if ($('in-sens-3d')) {
      $('in-sens-3d').value = save.sens3d || 100;
      $('val-sens-3d').textContent = (save.sens3d || 100) + '%';
      $('in-sens-3d').oninput = e => {
        save.sens3d = parseInt(e.target.value, 10) || 100;
        $('val-sens-3d').textContent = save.sens3d + '%';
        saveState();
      };
    }
    if ($('in-sens-2d')) {
      $('in-sens-2d').value = save.sens2d || 100;
      $('val-sens-2d').textContent = (save.sens2d || 100) + '%';
      $('in-sens-2d').oninput = e => {
        save.sens2d = parseInt(e.target.value, 10) || 100;
        $('val-sens-2d').textContent = save.sens2d + '%';
        saveState();
      };
    }
  }
  function project(tLon, tLat) {
    const f = (H / 2) / Math.tan(rad(FOV / 2));
    if (viewMode === '2d') {
      const dLon = tLon - lon, dLat = tLat - lat;
      return { vis: Math.abs(dLon) < 95, x: W / 2 + rad(dLon) * f, y: H / 2 - rad(dLat) * f, k: 1 };
    }
    const p1 = rad(tLat), t1 = rad(tLon), p0 = rad(lat), t0 = rad(lon);
    const vx = Math.cos(p1) * Math.sin(t1), vy = Math.sin(p1), vz = Math.cos(p1) * Math.cos(t1);
    const fx = Math.cos(p0) * Math.sin(t0), fy = Math.sin(p0), fz = Math.cos(p0) * Math.cos(t0);
    const rx = Math.cos(t0), rz = -Math.sin(t0);
    const ux = -Math.sin(p0) * Math.sin(t0), uy = Math.cos(p0), uz = -Math.sin(p0) * Math.cos(t0);

    const z = vx * fx + vy * fy + vz * fz;
    if (z <= 0.15) return { vis: false, x: 0, y: 0, k: 0 };
    const x = vx * rx + vz * rz;
    const y = vx * ux + vy * uy + vz * uz;
    return { vis: true, x: W / 2 + (x / z) * f, y: H / 2 - (y / z) * f, k: 1 / z };
  }

  function setupControls() {
    window.addEventListener('resize', resize);
    cvs.addEventListener('contextmenu', e => e.preventDefault());
    let touchStartY = 0;
    document.addEventListener('touchstart', e => {
      touchStartY = e.touches[0]?.clientY || 0;
      lockMaxSheet();
    }, { passive: true });
    document.addEventListener('touchmove', e => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      const card = e.target.closest('.card');
      if (!card) { e.preventDefault(); return; }
      const dy = (e.touches[0]?.clientY || 0) - touchStartY;
      const atTop = card.scrollTop <= 0 && dy > 0;
      const atBottom = card.scrollTop + card.clientHeight >= card.scrollHeight - 1 && dy < 0;
      if (atTop || atBottom) e.preventDefault();
    }, { passive: false });
    cvs.addEventListener('touchstart', e => {
      e.preventDefault();
      lockMaxSheet();
    }, { passive: false });
    cvs.addEventListener('pointerdown', e => {
      GameSFX.unlock();
      lockMaxSheet();
      if (e.button === 2 && playing) { triggerReload(); return; }
      if (playing && checkGloryTap(e.clientX, e.clientY)) return;
      if (!isDown) {
        isDown = true; aimPointerId = e.pointerId;
        px = e.clientX; py = e.clientY;
        document.body.style.cursor = 'none';
      }
    });
    window.addEventListener('pointermove', e => {
      if (!isDown || e.pointerId !== aimPointerId) return;
      const dx = e.clientX - px, dy = e.clientY - py;
      px = e.clientX; py = e.clientY;
      if (viewMode === '2d') {
        const s2d = 1.058 * ((save.sens2d || 100) / 100);
        const maxX = W / 2 - 32, maxY = H / 2 - 42;
        aimX = Math.max(-maxX, Math.min(maxX, aimX + dx * s2d));
        aimY = Math.max(-maxY, Math.min(maxY, aimY + dy * s2d));
        return;
      }
      const baseSens = (innerWidth <= 900 ? 1.44 : 1.15) * 0.9;
      const sens = baseSens * ((save.sens3d || 100) / 100);
      const maxX = W / 2 - 32, maxY = H / 2 - 42;
      aimX = Math.max(-maxX, Math.min(maxX, aimX + dx * sens));
      aimY = Math.max(-maxY, Math.min(maxY, aimY + dy * sens));
    });
    const endAim = e => {
      if (e.pointerId === aimPointerId) {
        isDown = false; aimPointerId = null; document.body.style.cursor = '';
      }
    };
    window.addEventListener('pointerup', endAim);
    window.addEventListener('pointercancel', endAim);
    window.addEventListener('keydown', e => {
      if ((e.code === 'Space' || e.code === 'KeyR') && playing) triggerReload();
    });

    $('btn-start').onclick = () => {
      GameSFX.unlock();
      if ((save.totalXp || 0) === 0 && !save.tutorialDone) {
        startTutorial();
      } else {
        startGame();
      }
    };
    $('btn-settings').onclick = () => {
      playing = false; testMode = false; isDown = false; aimPointerId = null; document.body.style.cursor = '';
      $('btn-exit-test')?.classList.add('hidden');
      renderMenu(); $('overlay').classList.remove('hidden');
    };
    $('btn-sound').onclick = () => {
      GameSFX.muted = !GameSFX.muted;
      $('btn-sound').textContent = GameSFX.muted ? '🔇' : '🔊';
    };
    const triggerBoxReload = e => {
      e.preventDefault(); e.stopPropagation();
      GameSFX.unlock(); triggerReload();
    };
    $('ammo-box').addEventListener('pointerdown', triggerBoxReload);
    $('ammo-box').onclick = triggerBoxReload;
  }

  function triggerRage(withTimeBonus = true) {
    if (rageMode) return;
    rageMode = true;
    rageBannerTimer = 2.6;
    rageShakeTimer = 2.0;
    shake = 42;
    if (withTimeBonus) timeLeft += 17;
    GameSFX.bonus();
    targets.forEach(t => {
      if (t.type === 'normal' && spriteBank.angryNormals) {
        t.spr = spriteBank.angryNormals[Math.floor(Math.random() * spriteBank.angryNormals.length)];
        t.maxHp = Math.round(t.maxHp * 1.5);
        t.hp = Math.round(t.hp * 1.5);
      }
    });
    updateGoalUI();
  }

  function animateTutBanner(applyFn) {
    const b = $('tut-banner');
    if (!b || b.classList.contains('hidden')) { applyFn(); return; }
    b.classList.add('slide-out');
    setTimeout(() => {
      applyFn();
      b.classList.remove('slide-out');
      b.classList.add('slide-in');
      void b.offsetWidth;
      b.classList.remove('slide-in');
    }, 240);
  }

  function setTutStep(step, immediate = false) {
    const applyStep = () => {
      tutStep = step;
      targets.length = 0;
      const steps = [
        '',
        'Ведите пальцем по экрану — при наведении на лентяя в него автоматически полетят задачи!',
        'Кофе почти закончился! Нажмите на колбу в углу экрана (или Пробел), чтобы заварить свежий.',
        'Наведите прицел на Начальника справа. Когда замигает «ТАП!!!», тапните по нему за 5 сек — отправите в отпуск (+3 кофе и +8с)!',
        'Быстро разбудите 3 лентяев подряд, чтобы заполнить шкалу ДЕДЛАЙНА до 100%!',
        '🔥 ДЕДЛАЙН АКТИВЕН! Бесконечный кофе и ×2 KPI — раздавайте задачи целям перед вами!',
        'Не трогайте ОТПУСКНИКОВ в красных очках! Выстрел сбрасывает комбо и тратит 2 кофе. Разбудите лентяя справа!',
        'Стажировка пройдена! Можете потренироваться ещё или нажать «Начать смену»:'
      ];
      const dispStep = step <= 4 ? step : (step === 5 ? 4 : 5);
      $('tut-step').textContent = step <= 6 ? `СТАЖИРОВКА · ШАГ ${dispStep} / 5` : 'СТАЖИРОВКА ЗАВЕРШЕНА';
      $('tut-text').textContent = steps[step] || '';
      $('tut-end-btns')?.classList.toggle('hidden', step !== 7);
      $('btn-skip-tut')?.classList.toggle('hidden', step === 7);

      const u = applyDeviceUI();
      const baseSz = 96 * (u.targetScale || 1);

      if (step === 1) {
        ammo = CFG.maxAmmo; reloading = false; renderAmmo();
        [[-16, -6], [16, 6]].forEach(([lx, ly]) => targets.push({
          lon: normLon(lon + lx), lat: ly, type: 'normal', isBoss: false, hits: 0, fading: false,
          spr: spriteBank.normals[0], hp: 1, maxHp: 1, hitFlash: 0, scale: 0.95, size: baseSz,
          vLon: 0, vLat: 0, waveAmp: 0, waveFreq: 1, phase: 0, jukeCd: 99, life: 999
        }));
      } else if (step === 2) {
        ammo = 1; reloading = false; renderAmmo();
      } else if (step === 3) {
        ammo = CFG.maxAmmo; reloading = false; renderAmmo();
        const bossHp = Math.round(getPlayerDmg() * 4.5);
        targets.push({
          lon: normLon(lon + 17), lat: -4, type: 'normal', isBoss: true, hits: 0, fading: false,
          spr: spriteBank.normals[1] || spriteBank.normals[0], hp: bossHp, maxHp: bossHp, hitFlash: 0,
          scale: 1, size: baseSz * 1.25, vLon: 0, vLat: 0, waveAmp: 0, waveFreq: 1, phase: 0, jukeCd: 99, life: 999
        });
      } else if (step === 4) {
        ammo = CFG.maxAmmo; reloading = false; renderAmmo();
        berserkCharge = 66; berserkTimer = 0; updateBerserkUI();
        [[-18, -7], [15, -8], [18, 8]].forEach(([lx, ly], idx) => targets.push({
          lon: normLon(lon + lx), lat: ly, type: 'normal', isBoss: false, hits: 0, fading: false,
          spr: spriteBank.normals[idx % spriteBank.normals.length], hp: 1, maxHp: 1, hitFlash: 0,
          scale: 0.95, size: baseSz, vLon: 0, vLat: 0, waveAmp: 0, waveFreq: 1, phase: 0, jukeCd: 99, life: 999
        }));
      } else if (step === 5) {
        [[-22, -10], [-11, 10], [0, -4], [12, 11], [22, -9]].forEach(([lx, ly], idx) => targets.push({
          lon: normLon(lon + lx), lat: ly, type: 'normal', isBoss: false, hits: 0, fading: false,
          spr: spriteBank.normals[idx % spriteBank.normals.length], hp: 1, maxHp: 1, hitFlash: 0,
          scale: 0.9, size: baseSz, vLon: (idx % 2 ? 1 : -1) * 8, vLat: 0, waveAmp: 3, waveFreq: 2, phase: idx, jukeCd: 99, life: 999
        }));
      } else if (step === 6) {
        berserkTimer = 0; berserkCharge = 0; updateBerserkUI();
        ammo = CFG.maxAmmo; reloading = false; renderAmmo();
        targets.push({
          lon: normLon(lon - 10), lat: 0, type: 'zero', isBoss: false, hits: 0, fading: false,
          spr: spriteBank.zeros[0], hp: 1, maxHp: 1, hitFlash: 0, scale: 1, size: baseSz,
          vLon: 0, vLat: 0, waveAmp: 0, waveFreq: 1, phase: 0, jukeCd: 99, life: 999
        });
        targets.push({
          lon: normLon(lon + 16), lat: 0, type: 'normal', isBoss: false, hits: 0, fading: false,
          spr: spriteBank.normals[0], hp: 1, maxHp: 1, hitFlash: 0, scale: 1, size: baseSz,
          vLon: 0, vLat: 0, waveAmp: 0, waveFreq: 1, phase: 0, jukeCd: 99, life: 999
        });
      } else if (step === 7) {
        save.tutorialDone = true;
        saveState();
        const initCount = viewMode === '3d' ? 7 : 6;
        for (let i = 0; i < initCount; i++) {
          spawnTarget(i, initCount);
          targets[targets.length - 1].scale = 0.85;
        }
      }
    };
    if (immediate) applyStep();
    else animateTutBanner(applyStep);
  }

  function startTutorial() {
    tutMode = true; testMode = false;
    lockMaxSheet();
    reloadAssets(true);
    score = 0; combo = 1; timeLeft = 99; ammo = CFG.maxAmmo; reloading = false;
    lon = 0; lat = 0; aimX = 0; aimY = 0;
    berserkCharge = 0; berserkTimer = 0; updateBerserkUI();
    rageMode = false; rageBannerTimer = 0;
    roundElapsed = 0; powerArgsTimer = 0; powerArgsUsed = false; powerBannerTimer = 0;
    $('crosshair')?.classList.remove('power-args');
    targets.length = 0; particles.length = 0; popups.length = 0;
    updateGoalUI();
    $('tut-banner').classList.remove('hidden', 'slide-out', 'slide-in');
    $('tut-end-btns')?.classList.add('hidden');
    $('overlay').classList.add('hidden');
    $('round-modal')?.classList.add('hidden');
    updateHUD(); renderAmmo(); playing = true;
    setTutStep(1, true);
  }

  function finishTutorial(goPlay = true) {
    tutMode = false; tutStep = 0;
    save.tutorialDone = true;
    saveState();
    $('tut-banner').classList.add('hidden');
    berserkCharge = 0; berserkTimer = 0; updateBerserkUI();
    if (goPlay) {
      startGame(false);
    } else {
      playing = false; document.body.style.cursor = '';
      renderMenu();
      $('overlay').classList.remove('hidden');
    }
  }


  function triggerBerserkWave() {
    const waveCount = viewMode === '3d' ? 7 : 6;
    for (let i = 0; i < waveCount; i++) {
      spawnTarget(i, waveCount, true);
      const t = targets[targets.length - 1];
      if (t) t.scale = 0.9;
    }
  }

  function addBerserkCharge(amount) {
    if (berserkTimer > 0) return;
    berserkCharge = Math.min(100, berserkCharge + amount);
    if (berserkCharge >= 100) {
      berserkCharge = 0;
      berserkTimer = 5.0;
      reloading = false;
      ammo = CFG.maxAmmo;
      renderAmmo();
      GameSFX.bonus();
      shake = 36;
      if (!tutMode) triggerBerserkWave();
    }
    updateBerserkUI();
  }

  function checkGloryTap(clientX, clientY) {
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      if (!t.staggered) continue;
      const pr = project(t.lon, t.lat);
      if (!pr.vis) continue;
      const sz = t.size * t.scale * pr.k;
      if (Math.hypot(clientX - pr.x, clientY - pr.y) <= Math.max(46, sz * 0.72)) {
        GameSFX.gloryKill();
        shake = 44;
        ammo = Math.min(CFG.maxAmmo, ammo + 3);
        reloading = false;
        renderAmmo();
        const glorySec = t.isBoss ? 8 : 4;
        timeLeft += glorySec;
        updateHUD();
        addBerserkCharge(19);
        for (let k = 0; k < 22; k++) {
          const ang = (Math.PI * 2 * k) / 22, spd = 90 + Math.random() * 170;
          particles.push({ lon: t.lon, lat: t.lat, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, col: '#ff7b00', life: 0.8 });
        }
        const mult = getCurLvl().scoreMult || 1;
        const effHp = Math.min(25, Math.round(t.maxHp / 10));
        const baseGlory = (10 + effHp * 2.5) * (t.isBoss ? 3.6 : 1);
        const pts = Math.max(12, Math.round(baseGlory * mult * (berserkTimer > 0 ? 1.5 : 1)));
        score += pts;
        if (t.isBoss) killBoss++;
        else if (rageMode) killAngry++;
        else killNormal++;
        popups.push({ lon: t.lon, lat: t.lat, text: `В ОТПУСК! +${pts} (+3 КОФЕ · +${glorySec}с)!`, col: '#ff9e00', life: 1.3 });
        targets.splice(i, 1);
        updateHUD();
        if (!tutMode && !testMode && !rageMode && score >= getGoalScore()) triggerRage(true);
        if (tutMode && tutStep === 3) setTimeout(() => setTutStep(4), 700);
        return true;
      }
    }
    return false;
  }

  function startGame(isTest = false) {
    testMode = !!isTest;
    tutMode = false;
    $('tut-banner')?.classList.add('hidden');
    lockMaxSheet();
    reloadAssets(true);
    score = 0; combo = 1; timeLeft = testMode ? 99 : CFG.roundTime; ammo = CFG.maxAmmo; reloading = false;
    clocksSpawned = 0; clockCheckTimer = 5.0; hitFlashTimer = 0; bossBonusScore = 0;
    shotsCount = 0; killNormal = 0; killAngry = 0; killBoss = 0;
    rageMode = false; rageBannerTimer = 0;
    roundElapsed = 0; powerArgsTimer = 0; powerArgsUsed = false;
    lastGlLon = 999; lastGlLat = 999; lastSecDisp = -1;
    $('crosshair')?.classList.remove('power-args');
    berserkCharge = 0; berserkTimer = 0; updateBerserkUI();
    lon = 0; lat = 0; aimX = 0; aimY = 0;
    targets.length = 0; particles.length = 0; popups.length = 0;
    updateGoalUI();
    $('btn-exit-test')?.classList.toggle('hidden', !testMode);
    $('overlay').classList.add('hidden');
    $('round-modal')?.classList.add('hidden');
    updateHUD(); renderAmmo(); playing = true;
    // Мгновенно и равномерно заполняем поле по кругу/сетке, чтобы цели не кучковались
    const initCount = viewMode === '3d' ? 7 : 6;
    for (let i = 0; i < initCount; i++) {
      spawnTarget(i, initCount);
      targets[targets.length - 1].scale = 0.8;
    }
  }


  function triggerReload() {
    if (reloading || ammo === CFG.maxAmmo) return;
    reloading = true; reloadStart = performance.now();
    GameSFX.reload(getReloadMs() / 1000); renderAmmo();
    if (tutMode && tutStep === 2) {
      setTimeout(() => { if (tutMode && tutStep === 2) setTutStep(3); }, 850);
    }
  }

  function renderAmmo() {
    const fill = $('coffee-fill'), box = $('ammo-box'), ch = $('crosshair');
    if (fill) {
      const pct = Math.max(0, Math.min(100, (ammo / CFG.maxAmmo) * 100));
      fill.style.height = pct + '%';
    }
    const isLow = ammo > 0 && ammo <= 2 && !reloading;
    box.classList.toggle('low-ammo', isLow);
    box.classList.toggle('empty-warn', ammo === 0 && !reloading);
    ch.classList.toggle('low-ammo', isLow);
    ch.classList.toggle('reloading', reloading);
    ch.classList.toggle('disabled', reloading || ammo <= 0);
    $('ammo-count').textContent = reloading ? 'ВАРИМ...' : `${ammo} / ${CFG.maxAmmo}`;
  }

  function spawnTarget(slotIdx = -1, slotTotal = 1, forceHeavy = false) {
    const lvl = getCurLvl();
    const u = applyDeviceUI();
    const skill = save.skillFactor || 1.0;
    const r = Math.random();
    let type = 'normal', isBoss = false, timeBonus = 0, clockHp = 1;

    const lvlNum = getLvlNum();
    const inBerserk = (forceHeavy === true) || berserkTimer > 0;
    const canSpawnBoss = !tutMode && !testMode && lvlNum >= 4;
    const bossChance = canSpawnBoss ? (lvlNum >= 6 ? (1 / 26) : (1 / 38)) : 0;

    if (forceHeavy === 'clock') {
      type = 'clock';
      clocksSpawned++;
      if (Math.random() < 0.3) {
        isBoss = true;
        clockHp = Math.max(20, Math.round(lvl.baseHp * 2.2));
        timeBonus = 8 + Math.floor(Math.random() * 5); // Часы-Босс: +8..12 сек
      } else {
        const tier = 1 + Math.floor(Math.random() * 3);
        clockHp = Math.max(10, Math.round(getPlayerDmg() * (tier * 0.85)));
        timeBonus = 2 + tier * 2; // +4, +6 или +8 сек
      }
    } else if (!inBerserk && r < lvl.zeroChance) {
      type = 'zero';
    } else if (bossChance > 0 && Math.random() < bossChance) {
      isBoss = true;
    }

    const normPool = (rageMode && spriteBank.angryNormals) ? spriteBank.angryNormals : spriteBank.normals;
    const poolSpr = type === 'clock' ? spriteBank.clocks : (type === 'zero' ? spriteBank.zeros : normPool);
    const sprHolder = poolSpr[Math.floor(Math.random() * poolSpr.length)];

    const rageHpMult = (rageMode && type === 'normal') ? 1.5 : 1;
    const bskHpMult = (inBerserk && type === 'normal') ? 1.5 : 1;
    const baseHp = Math.max(10, Math.round(lvl.baseHp * rageHpMult * bskHpMult));
    // Чем выше уровень, тем плотнее Босс (множитель от 3.5x на 4 ур. и выше каждые 3 уровня)
    const bossTier = Math.max(0, Math.floor((lvlNum - 4) / 3));
    const bossHpMult = 3.5 + bossTier * 0.55;
    const maxHp = type === 'zero' ? 1 : (type === 'clock' ? clockHp : (isBoss ? Math.round(baseHp * bossHpMult) : baseHp));
    const baseSz = (isBoss ? 124 : (type === 'clock' ? 84 : 92)) * (u.targetScale || 1);
    const spd = lvl.speedMult;

    const lvlRank = Math.min(5, lvlNum);
    const waveAmp = lvlRank >= 2 ? Math.min(10, 3.5 + lvlRank * 1.2) : 0;
    const waveFreq = 1.5 + Math.random() * 0.8;
    const phase = Math.random() * Math.PI * 2;
    const jukeCd = lvlRank >= 4 ? (4.2 + Math.random() * 1.6) : 99;

    // 4-6 ур.: босс; 7+: Телепорт; 10+: Бастион; 13+: Призыватель; 15+: Двойной регламент; 18+: Удалёнщик
    let bossKind = null, shield = 0, maxShield = 0, armor = 0, maxArmor = 0, abilityCd = 0;
    const isGhost = !tutMode && !testMode && !isBoss && type === 'normal' && lvlNum >= 18 && Math.random() < 0.22;
    if (isBoss && type === 'normal') {
      const poolKinds = ['normal_boss'];
      if (lvlNum >= 7) poolKinds.push('teleport');
      if (lvlNum >= 10) poolKinds.push('bastion');
      if (lvlNum >= 13) poolKinds.push('summoner');
      bossKind = poolKinds[Math.floor(Math.random() * poolKinds.length)];
      if (bossKind === 'normal_boss') {
        timeBonus = 3 + Math.floor(Math.random() * 2);
      } else if (bossKind === 'teleport') {
        timeBonus = 4 + Math.floor(Math.random() * 3);
      } else if (bossKind === 'bastion') {
        maxShield = Math.max(15, Math.round(maxHp * 0.65));
        shield = maxShield;
        abilityCd = 6.0;
        timeBonus = 6 + Math.floor(Math.random() * 3);
      } else if (bossKind === 'summoner') {
        abilityCd = 4.5;
        timeBonus = 7 + Math.floor(Math.random() * 3);
      }
      if (lvlNum >= 15 && Math.random() < 0.45) {
        if (!maxShield) { maxShield = Math.max(15, Math.round(maxHp * 0.5)); shield = maxShield; }
        maxArmor = Math.max(15, Math.round(maxHp * 0.55));
        armor = maxArmor;
        timeBonus += 3;
      }
    }

    if (viewMode === '2d') {
      const span = 128 / Math.max(1, slotTotal);
      const tLon2d = slotIdx >= 0
        ? (-64 + span * (slotIdx + 0.5) + (Math.random() - 0.5) * span * 0.4)
        : (-66 + Math.random() * 132);
      const tLat2d = slotIdx >= 0
        ? (((slotIdx % 2 === 0 ? -1 : 1) * (8 + Math.random() * 14)))
        : (-24 + Math.random() * 48);
      targets.push({
        lon: tLon2d, lat: tLat2d,
        type, isBoss, bossKind, shield, maxShield, armor, maxArmor, isGhost, ghostTimer: Math.random() * 4,
        abilityCd, timeBonus, hits: 0, fading: false, spr: sprHolder, hp: maxHp, maxHp, hitFlash: 0, scale: 0.05, size: baseSz,
        vLon: (Math.random() < 0.5 ? -1 : 1) * (16 + Math.random() * 14) * spd,
        vLat: (Math.random() - 0.5) * 18 * spd,
        waveAmp, waveFreq, phase, jukeCd, life: (isBoss || type === 'clock') ? 999 : 19.0
      });
      return;
    }
    let tLon;
    if (slotIdx >= 0 && slotTotal > 1) {
      const sector = 360 / slotTotal;
      tLon = normLon(lon + 18 + sector * slotIdx + (Math.random() - 0.5) * sector * 0.45);
    } else {
      const side = Math.random() < 0.5 ? -1 : 1;
      tLon = normLon(lon + side * (25 + Math.random() * 155));
    }
    const tLat = slotIdx >= 0
      ? ((slotIdx % 3 - 1) * 14 + (Math.random() - 0.5) * 8)
      : (-22 + Math.random() * 48);
    const dir = Math.random() < 0.5 ? -1 : 1;
    targets.push({
      lon: tLon, lat: tLat, type, isBoss, bossKind, shield, maxShield, armor, maxArmor, isGhost, ghostTimer: Math.random() * 4,
      abilityCd, timeBonus, hits: 0, fading: false, spr: sprHolder, hp: maxHp, maxHp, hitFlash: 0,
      scale: 0.05, size: baseSz,
      vLon: dir * (19 + Math.random() * 9) * spd, vLat: (Math.random() - 0.5) * 9 * spd,
      waveAmp, waveFreq, phase, jukeCd, life: (isBoss || type === 'clock') ? 999 : 24.0
    });
  }


  function spawnBurst(t) {
    const col = t.type === 'clock' ? '#ffbe0b' : (t.type === 'zero' ? '#ff0055' : '#00f5d4');
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.3, spd = 70 + Math.random() * 160;
      particles.push({ lon: t.lon, lat: t.lat, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, col, life: 0.65 });
    }
  }

  function shoot(t) {
    if (t.staggered) return;
    if (reloading || (ammo <= 0 && berserkTimer <= 0)) return;
    if (berserkTimer <= 0) ammo--;
    shotsCount++; renderAmmo(); shake = t.isBoss ? 42 : 30;
    hitFlashTimer = 0.16; $('crosshair').classList.add('hit-flash');
    const dmg = getPlayerDmg();
    const mult = getCurLvl().scoreMult || 1;

    if (t.type === 'zero') {
      combo = 1;
      ammo = Math.max(0, ammo - 2);
      renderAmmo();
      GameSFX.zero(); spawnBurst(t);
      popups.push({ lon: t.lon, lat: t.lat, text: 'ОН В ОТПУСКЕ! x1 (-2 КОФЕ)', col: '#ff2a55', life: 1.1 });
      targets.splice(targets.indexOf(t), 1); updateHUD();
      return;
    }

    t.hitFlash = 0.16; t.hits = (t.hits || 0) + 1;
    if (t.armor > 0) {
      const absorbed = Math.min(t.armor, dmg);
      t.armor -= absorbed;
      const rem = dmg - absorbed;
      if (rem > 0 && t.shield > 0) {
        const shAbs = Math.min(t.shield, rem);
        t.shield -= shAbs;
        if (rem - shAbs > 0) t.hp -= (rem - shAbs);
      } else if (rem > 0) {
        t.hp -= rem;
      }
      if (t.armor <= 0) {
        popups.push({ lon: t.lon, lat: t.lat + 6, text: '🔱 РЕГЛАМЕНТ СНЯТ!', col: '#ffbe0b', life: 0.8 });
      }
    } else if (t.shield > 0) {
      const absorbed = Math.min(t.shield, dmg);
      t.shield -= absorbed;
      const rem = dmg - absorbed;
      if (rem > 0) t.hp -= rem;
      if (t.shield <= 0) {
        popups.push({ lon: t.lon, lat: t.lat + 5, text: 'ЩИТ ПРОБИТ!', col: '#00b4ff', life: 0.75 });
      }
    } else {
      t.hp -= dmg;
      // Магнитный щит (с 9 ур. при серии побед >=2, шанс 1/5, прочность в 1.5 раза меньше цели + смещение как у Босса)
      if (!t.shieldUsed && !t.isBoss && t.type === 'normal' && getLvlNum() >= 9 && (save.winStreak || 0) >= 2 && t.hp > 0 && t.hp / t.maxHp <= 0.35) {
        t.shieldUsed = true;
        if (Math.random() < 0.2) {
          t.maxShield = Math.max(1, Math.round(t.maxHp / 1.5));
          t.shield = t.maxShield;
          const dash = viewMode === '2d' ? 10 : 13;
          t.lon = viewMode === '2d'
            ? Math.max(-64, Math.min(64, t.lon + (Math.random() < 0.5 ? -dash : dash)))
            : normLon(t.lon + (Math.random() < 0.5 ? -dash : dash));
          t.lat = Math.max(-24, Math.min(24, t.lat + (Math.random() < 0.5 ? -6 : 6)));
          t.vLon = -t.vLon;
          popups.push({ lon: t.lon, lat: t.lat + 5, text: '🛡 ПАПКА ПРАВОК!', col: '#00b4ff', life: 0.85 });
        }
      }
    }

    if (t.hp > 0) {
      GameSFX.shoot(combo);
      // Добивание: после 3-го уровня, если сделано >=3 выстрелов и остался ровно 1 последний выстрел до смерти (t.hp <= dmg), шанс 1/5
      const isTutBoss = tutMode && tutStep === 3;
      const isLastShot = t.hp <= dmg;
      const canStagger = isTutBoss
        ? (t.hits >= 3 && isLastShot)
        : (getLvlNum() > 3 && t.hits >= 3 && isLastShot && Math.random() < 0.2);
      if (!t.staggerUsed && t.type === 'normal' && canStagger) {
        const dur = isTutBoss ? 5.0 : 1.4;
        t.staggered = true;
        t.staggerUsed = true;
        t.staggerMax = dur;
        t.staggerTimer = dur;
        lockTarget = null;
        lockTime = 0;
        return;
      }
      // Скорость набора Берсерка снижена ещё на 25% (+2.2% за попадание по жирной цели)
      if (t.type === 'normal') addBerserkCharge(2.2);
      const hitBonus = t.isBoss ? 2 : 1;
      score += hitBonus;
      updateHUD();
      popups.push({ lon: t.lon, lat: t.lat - 4, text: `+${hitBonus}`, col: '#80ffea', life: 0.5 });
      if (t.isBoss && t.hits % 3 === 0) {
        const isTp = t.bossKind === 'teleport';
        const dash = isTp ? (viewMode === '2d' ? 24 : 32) : (viewMode === '2d' ? 10 : 13);
        t.lon = viewMode === '2d'
          ? Math.max(-64, Math.min(64, t.lon + (Math.random() < 0.5 ? -dash : dash)))
          : normLon(t.lon + (Math.random() < 0.5 ? -dash : dash));
        t.lat = Math.max(-24, Math.min(24, t.lat + (Math.random() < 0.5 ? -8 : 8)));
        t.vLon = -t.vLon;
        t.vLat = -t.vLat;
        popups.push({ lon: t.lon, lat: t.lat + 4, text: isTp ? '⚡ ТЕЛЕПОРТ!' : 'РЫВОК!', col: isTp ? '#c77dff' : '#ffbe0b', life: 0.8 });
      }
      return;
    }

    spawnBurst(t);
    if (t.isBoss) killBoss++;
    else if (t.type === 'normal' && rageMode) killAngry++;
    else if (t.type === 'normal') killNormal++;

    const lvlFlat = Math.min(10, getLvlNum() - 1) * 3;
    const effHp = Math.min(25, Math.round(t.maxHp / 10));
    const twinMult = t.isBoard ? 10 : (t.isTwin ? 6 : 1);
    const ghostMult = t.isGhost ? 1.5 : 1;
    const basePts = t.type === 'clock'
      ? ((12 + effHp * 3) * (t.isBoss ? 3.6 : 1))
      : ((10 + effHp * 2.5 + lvlFlat) * (t.isBoss ? 4 : 1) * twinMult * ghostMult);

    // С 21-го уровня: вирусная волна при разгоне Босса или Отдела снимает щиты и 30% HP соседям
    if ((t.isBoss || t.isTwin) && getLvlNum() >= 21) {
      let hitChain = 0;
      targets.forEach(o => {
        if (o !== t && o.type === 'normal') {
          const dL = viewMode === '2d' ? Math.abs(o.lon - t.lon) : Math.abs(diffLon(o.lon, t.lon));
          if (dL < 22 && Math.abs(o.lat - t.lat) < 22) {
            o.shield = 0;
            o.hp = Math.max(1, Math.round(o.hp * 0.7));
            o.hitFlash = 0.25;
            hitChain++;
          }
        }
      });
      if (hitChain > 0) {
        popups.push({ lon: t.lon, lat: t.lat + 7, text: `⚡ РАССЫЛКА ПО ОТДЕЛУ (${hitChain})!`, col: '#00f5d4', life: 1.0 });
      }
    }
    const bonusMult = (1 + (combo - 1) * 0.1 + (rageMode ? 0.25 : 0)) * (berserkTimer > 0 ? 2 : 1);
    const pts = Math.max(5, Math.round(basePts * bonusMult * mult));
    score += pts; combo = Math.min(6, combo + 1);
    // Скорость набора Берсерка снижена ещё на 25% (+12% за обычное убийство)
    if (t.type === 'normal') addBerserkCharge(t.isTwin ? 22 : 12);
    if (t.isBoss) bossBonusScore += pts;
    if (!tutMode && !testMode && !rageMode && score >= getGoalScore()) triggerRage(true);

    // Бонус времени за часы и уникальных монстров (x2 за Боссов и слившихся)
    let addSec = (t.timeBonus || 0) * (t.isBoss ? 2 : 1);
    if (!addSec && t.type === 'normal') {
      if (t.isTwin) addSec = (5 + Math.floor(Math.random() * 3)) * 2; // +10..14 сек за Отдел в аврале
      else if (t.shieldUsed && t.maxShield > 0) addSec = 4 + Math.floor(Math.random() * 2); // +4..5 сек за Щитоносца
    }
    if (addSec > 0) {
      timeLeft += addSec;
    }

    if (t.type === 'clock') {
      clockCheckTimer = 5.0;
      GameSFX.bonus();
      const label = t.isBoss ? `ДВОЙНОЙ ЭСПРЕССО +${pts} (+${addSec}с)!` : `КОФЕ-БРЕЙК +${pts} (+${addSec}с)`;
      popups.push({ lon: t.lon, lat: t.lat, text: label, col: '#ffbe0b', life: 1.2 });
    } else if (t.isBoss) {
      GameSFX.bonus();
      if (t.bossKind === 'bastion') {
        targets.forEach(o => { if (o !== t && o.type === 'normal') { o.shield = 0; o.hp = Math.max(1, o.hp - 2); } });
      }
      const bNames = { teleport: '⚡ НА СОЗВОНЕ', bastion: '🛡 БЮРОКРАТ', summoner: '👥 ПЛАНЁРКА' };
      const bTitle = bNames[t.bossKind] || 'НАЧАЛЬНИК';
      popups.push({ lon: t.lon, lat: t.lat, text: `${bTitle} +${pts} (+${addSec}с)!`, col: '#ffaa44', life: 1.35 });
    } else if (t.isTwin) {
      GameSFX.bonus();
      popups.push({ lon: t.lon, lat: t.lat, text: `ОТДЕЛ В АВРАЛЕ x3 +${pts} (+${addSec}с)!`, col: '#c77dff', life: 1.25 });
    } else {
      GameSFX.shoot(combo);
      const secTxt = addSec > 0 ? ` (+${addSec}с)` : '';
      popups.push({ lon: t.lon, lat: t.lat, text: `+${pts}${secTxt}`, col: '#00f5d4', life: 1.0 });
    }
    targets.splice(targets.indexOf(t), 1); updateHUD();

    if (tutMode) {
      if (tutStep === 1 && targets.length === 0) setTimeout(() => setTutStep(2), 550);
      else if (tutStep === 4 && berserkTimer > 0) setTutStep(5, true);
      else if (tutStep === 6 && !targets.some(x => x.type === 'normal')) setTimeout(() => setTutStep(7), 550);
    }
  }

  function finishRound() {
    playing = false; timeLeft = 0; document.body.style.cursor = '';
    $('btn-exit-test')?.classList.add('hidden');
    if (testMode) {
      testMode = false;
      renderMenu();
      $('overlay').classList.remove('hidden');
      $('ctrl-modal').classList.remove('hidden');
      return;
    }
    save.totalXp += score; save.wallet += score;

    const lvlNum = getLvlNum();
    const goal = getGoalScore();
    const passed = score >= goal;

    if (passed) {
      save.failStreak = 0;
      save.winStreak = (save.winStreak || 0) + 1;
      save.hpAdapt = Math.min(1.8, +((save.hpAdapt || 1.0) * 1.03).toFixed(3));
      save.spdAdapt = Math.min(1.3, +((save.spdAdapt || 1.0) * 1.01).toFixed(3));
      if (lvlNum >= (save.unlockedLvl || 1)) {
        const nextStep = 150 + lvlNum * 145;
        // Цель опирается на фактический заработок игрока (72% от результата), но не превышает 1.35x от расчётной нормы уровня
        const playerBased = Math.min(Math.round(nextStep * 1.35), Math.round(score * 0.72));
        save.nextGoal = Math.max(nextStep, playerBased);
      }
      save.unlockedLvl = Math.max(save.unlockedLvl || 1, lvlNum + 1);
      save.selLvl = lvlNum + 1;
    } else {
      save.winStreak = 0;
      save.failStreak = (save.failStreak || 0) + 1;
      // Мягкий откат сложности на 5%, чтобы не бесило (опыт за уровень не снижается)
      save.spdAdapt = Math.max(0.7, +((save.spdAdapt || 1.0) * 0.95).toFixed(3));
      if (save.failStreak >= 2) {
        save.hpAdapt = Math.max(0.65, +((save.hpAdapt || 1.0) * 0.95).toFixed(3));
      }
      if (lvlNum === (save.unlockedLvl || 1)) {
        const minStep = 150 + (lvlNum - 1) * 145;
        save.nextGoal = Math.max(minStep, Math.round(goal * 0.88));
      }
    }

    saveState();
    syncLeaderboard(score);

    $('rm-status').textContent = passed
      ? `УРОВЕНЬ ${lvlNum} ПРОЙДЕН!`
      : `НЕ ХВАТИЛО ${Math.max(0, goal - score)} ОЧ.`;
    $('rm-score').textContent = `+${score}`;
    $('rm-shots').textContent = shotsCount;
    $('rm-normal').textContent = killNormal;
    $('rm-angry').textContent = killAngry;
    $('rm-boss').textContent = killBoss;

    $('round-modal').classList.remove('hidden');
    $('btn-rm-next').onclick = () => {
      $('round-modal').classList.add('hidden');
      renderMenu();
      const chBtn = $('btn-challenge');
      if (chBtn) chBtn.onclick = () => shareChallenge(score > 0 ? score : (save.totalXp || 0));
      $('overlay').classList.remove('hidden');
    };
  }

  async function syncLeaderboard(addScore) {
    if (!CFG.leaderboardUrl) return;
    try {
      const resp = await fetch(CFG.leaderboardUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: CFG.maxBot?.gameId || 'office',
          userId: save.uid,
          name: save.name,
          score: addScore,
          totalXp: save.totalXp,
          bestSurvSec: save.bestSurvSec || 0,
          lastResetEpoch: save.lastResetEpoch || 0
        })
      });
      const data = await resp.json();
      if (data.ok) {
        const targetEpoch = Math.max(data.resetEpoch || 0, data.personalReset || 0);
        if (targetEpoch > (save.lastResetEpoch || 0)) {
          const keepCustomName = localStorage.getItem('office_name_custom') ? save.name : null;
          localStorage.removeItem('office_save');
          localStorage.removeItem('office_game_cfg');
          const freshSave = { lastResetEpoch: targetEpoch };
          if (keepCustomName) freshSave.name = keepCustomName;
          localStorage.setItem('office_save', JSON.stringify(freshSave));
          location.reload();
          return;
        }

        if (Array.isArray(data.top)) onlineTop = data.top;
        renderMenu();
      }
    } catch (e) {}
  }

  function shareChallenge(pts) {
    const gid = CFG.maxBot?.gameId || 'office';
    const fallbackSite = ['https://games.wolf-studio.ru'].join('/');
    const site = (CFG.siteUrl || fallbackSite).replace(/\/+$/, '');
    const isMax = Boolean(window.WebApp?.initData);
    const param = 'max_' + gid + (pts > 0 ? '_beat_' + pts : '');
    const link = isMax ? (site + '/?to=' + param) : (site + '/');
    const tpl = CFG.maxBot?.shareText || 'Я набрал {score} оч. в «{title}»! Попробуй побить мой офисный рекорд:';
    const text = tpl.replace(/\{score\}/g, pts).replace(/\{title\}/g, CFG.gameTitle || 'OFFICE RUSH');

    if (window.WebApp?.shareMaxContent) {
      window.WebApp.shareMaxContent({ text, link });
    } else if (navigator.share) {
      navigator.share({ title: CFG.gameTitle, text, url: link }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(`${text} ${link}`);
      alert('Ссылка-вызов скопирована в буфер обмена!');
    }
  }

  function updateHUD() {
    $('score').textContent = score; $('combo').textContent = combo;
    const sec = Math.max(0, Math.ceil(timeLeft));
    if (sec !== lastSecDisp) {
      lastSecDisp = sec;
      $('nixie-timer').textContent = String(sec).padStart(2, '0');
    }
  }

  function drawBg() {
    if (viewMode === '3d' && glState) {
      if (glCvs.style.display !== 'block') glCvs.style.display = 'block';
      if (Math.abs(lon - lastGlLon) < 0.01 && Math.abs(lat - lastGlLat) < 0.01) return;
      lastGlLon = lon; lastGlLat = lat;
      const { gl, res, rot, tanFov } = glState;
      gl.uniform2f(res, glCvs.width, glCvs.height); gl.uniform2f(rot, rad(lon), rad(lat));
      gl.uniform1f(tanFov, Math.tan(rad(FOV / 2)));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      return;
    }
    glCvs.style.display = 'none';
    const pImg = panoHolder.img;
    const pw = pImg.width || 2048, ph = pImg.height || 1024;
    const f = (H / 2) / Math.tan(rad(FOV / 2));
    const scale = Math.max((W + rad(110) * f) / (pw * 0.75), (H + rad(44) * f) / ph);
    const dw = pw * scale, dh = ph * scale;
    ctx.drawImage(pImg, (W - dw) / 2 - rad(lon) * f, (H - dh) / 2 + rad(lat) * f, dw, dh);
  }

  function drawScene(dt) {
    ctx.clearRect(0, 0, W, H);
    let sx = 0, sy = 0;
    if (rageShakeTimer > 0) {
      rageShakeTimer -= dt;
      shake = Math.max(shake, 26);
    }
    if (shake > 0.2) {
      sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake;
      shake *= 0.86;
    } else { shake = 0; }

    const tr = sx || sy ? `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px)` : '';
    glCvs.style.transform = tr; cvs.style.transform = tr;
    drawBg();

    const chX = W / 2 + aimX, chY = H / 2 + aimY;
    $('crosshair').style.left = (chX + sx * 0.7) + 'px';
    $('crosshair').style.top = (chY + sy * 0.7) + 'px';

    let left = false, right = false, bonus = false, hovered = null;
    targets.forEach(t => {
      if (t.hitFlash > 0) t.hitFlash -= dt;
      const pr = project(t.lon, t.lat);
      const dLon = viewMode === '2d' ? (t.lon - lon) : diffLon(t.lon, lon);
      if (t.type !== 'zero' && (!pr.vis || pr.x < 16 || pr.x > W - 16)) {
        if (dLon < 0) left = true; else right = true;
        if (t.type === 'clock') bonus = true;
      }
      if (pr.vis) {
        const sz = t.size * t.scale * pr.k;
        if (sz > 2 && pr.x > -sz && pr.x < W + sz) {
          ctx.save();
          if (t.isGhost && t.ghostHidden) {
            ctx.globalAlpha = 0.24;
          }
          if (t.armor > 0) {
            ctx.strokeStyle = '#ffbe0b';
            ctx.lineWidth = 3.5;
            ctx.beginPath(); ctx.arc(pr.x, pr.y, sz * 0.61, 0, Math.PI * 2); ctx.stroke();
          }
          if (t.shield > 0) {
            ctx.fillStyle = 'rgba(0, 180, 255, 0.16)';
            ctx.strokeStyle = '#00b4ff';
            ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(pr.x, pr.y, sz * 0.54, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          if (t.isBoss) {
            const p = 1 + Math.sin(performance.now() * 0.007) * 0.08;
            const bCol = t.bossKind === 'teleport' ? '#c77dff' : (t.bossKind === 'bastion' ? '#00b4ff' : (t.bossKind === 'summoner' ? '#00ff88' : '#ffb347'));
            ctx.strokeStyle = bCol; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(pr.x, pr.y, sz * 0.48 * p, 0, Math.PI * 2); ctx.stroke();
          }
          if (rageMode && t.type === 'normal' && !t.isBoss) {
            ctx.strokeStyle = 'rgba(255, 30, 66, 0.75)'; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.arc(pr.x, pr.y, sz * 0.46, 0, Math.PI * 2); ctx.stroke();
          }
          if (t.staggered) {
            const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.08;
            const grd = ctx.createRadialGradient(pr.x, pr.y, sz * 0.15, pr.x, pr.y, sz * 0.85 * pulse);
            grd.addColorStop(0, 'rgba(255, 220, 80, 0.7)');
            grd.addColorStop(0.55, 'rgba(255, 110, 0, 0.42)');
            grd.addColorStop(1, 'rgba(255, 80, 0, 0)');
            ctx.fillStyle = grd;
            ctx.beginPath(); ctx.arc(pr.x, pr.y, sz * 0.85 * pulse, 0, Math.PI * 2); ctx.fill();
          }
          if (innerWidth > 900 || t.staggered || t.hitFlash > 0) {
            ctx.shadowColor = t.staggered ? '#ff9e00' : (t.hitFlash > 0 ? '#00ff66' : (t.isBoss ? '#cd7f32' : (t.type === 'clock' ? '#ffbe0b' : (t.type === 'zero' ? '#ff0055' : (rageMode ? '#ff1e42' : '#00f5d4')))));
            ctx.shadowBlur = t.staggered ? 22 : (t.hitFlash > 0 ? 18 : 14);
          }
          ctx.drawImage(t.spr.img, pr.x - sz / 2, pr.y - sz / 2, sz, sz);
          if (t.staggered) {
            const frac = Math.max(0, t.staggerTimer / (t.staggerMax || 1.4));
            ctx.shadowBlur = 12; ctx.shadowColor = '#ffbe0b';
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(pr.x, pr.y, sz * 0.56, 0, Math.PI * 2); ctx.stroke();
            ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 5;
            ctx.beginPath(); ctx.arc(pr.x, pr.y, sz * 0.56, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); ctx.stroke();
            ctx.font = '900 16px system-ui, sans-serif'; ctx.textAlign = 'center';
            ctx.lineWidth = 4; ctx.strokeStyle = '#070212';
            ctx.strokeText('ТАП!!!', pr.x, pr.y - sz * 0.68);
            ctx.fillStyle = '#ffbe0b';
            ctx.fillText('ТАП!!!', pr.x, pr.y - sz * 0.68);
          } else if (t.isBoss && t.scale > 0.4) {
            ctx.shadowBlur = 0; ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'center';
            ctx.lineWidth = 3; ctx.strokeStyle = '#070212';
            const bTitles = { normal_boss: 'НАЧАЛЬНИК', teleport: '⚡ НА СОЗВОНЕ', bastion: '🛡 БЮРОКРАТ', summoner: '👥 ПЛАНЁРКА' };
            const bossTxt = t.type === 'clock' ? `☕ +${t.timeBonus}с КОФЕ-БОСС ☕` : `★ ${bTitles[t.bossKind] || 'НАЧАЛЬНИК'} ★`;
            ctx.strokeText(bossTxt, pr.x, pr.y - sz * 0.72);
            ctx.fillStyle = '#ffbe0b';
            ctx.fillText(bossTxt, pr.x, pr.y - sz * 0.72);
          } else if (t.isTwin && t.scale > 0.4) {
            ctx.shadowBlur = 0; ctx.font = '900 11px system-ui, sans-serif'; ctx.textAlign = 'center';
            ctx.lineWidth = 3; ctx.strokeStyle = '#070212';
            ctx.strokeText('ОТДЕЛ x3', pr.x, pr.y - sz * 0.7);
            ctx.fillStyle = '#c77dff';
            ctx.fillText('ОТДЕЛ x3', pr.x, pr.y - sz * 0.7);
          } else if (t.type === 'clock' && t.scale > 0.5 && t.timeBonus) {
            ctx.shadowBlur = 0; ctx.font = '900 12px system-ui, sans-serif'; ctx.textAlign = 'center';
            ctx.lineWidth = 3; ctx.strokeStyle = '#070212';
            ctx.strokeText(`+${t.timeBonus}с`, pr.x, pr.y - sz * 0.68);
            ctx.fillStyle = '#ffbe0b';
            ctx.fillText(`+${t.timeBonus}с`, pr.x, pr.y - sz * 0.68);
          }

          // Полоска здоровья (красная) и полоска магнитного щита (синяя)
          if ((t.maxHp > 1 || t.shield > 0) && t.scale > 0.5) {
            const bw = sz * 0.7, bh = 5, bx = pr.x - bw / 2, by = pr.y - sz * 0.58;
            ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
            ctx.fillStyle = '#ff2a85';
            ctx.fillRect(bx, by, bw * Math.max(0, t.hp / t.maxHp), bh);
            if (t.shield > 0 && t.maxShield > 0) {
              ctx.fillStyle = 'rgba(0,0,0,0.75)';
              ctx.fillRect(bx - 1, by - 7, bw + 2, 5);
              ctx.fillStyle = '#00b4ff';
              ctx.fillRect(bx, by - 6, bw * Math.max(0, t.shield / t.maxShield), 3);
            }
          }
          ctx.restore();
          if (!t.staggered && !t.ghostHidden && Math.hypot(pr.x - chX, pr.y - chY) < sz * 0.45) hovered = t;
        }
      }
    });

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i]; p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.lon += p.vx * dt * 0.14; p.lat += p.vy * dt * 0.14;
      const pr = project(p.lon, p.lat);
      if (pr.vis) {
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 1.5)); ctx.fillStyle = p.col;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, 4 * pr.k, 0, Math.PI * 2); ctx.fill();
      }
    }

    ctx.font = '900 26px system-ui, sans-serif'; ctx.textAlign = 'center';
    for (let i = popups.length - 1; i >= 0; i--) {
      const pp = popups[i]; pp.life -= dt;
      if (pp.life <= 0) { popups.splice(i, 1); continue; }
      pp.lat += 14 * dt;
      const pr = project(pp.lon, pp.lat);
      if (pr.vis) {
        ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, pp.life * 2.5));
        ctx.lineWidth = 5; ctx.strokeStyle = '#070212'; ctx.strokeText(pp.text, pr.x, pr.y);
        ctx.shadowColor = pp.col; ctx.shadowBlur = 14; ctx.fillStyle = pp.col;
        ctx.fillText(pp.text, pr.x, pr.y); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;

    $('edge-left').style.opacity = left ? '1' : '0';
    $('edge-right').style.opacity = right ? '1' : '0';
    $('edge-left').classList.toggle('bonus', bonus);
    $('edge-right').classList.toggle('bonus', bonus);
    return hovered;
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) { lastFrame = now; return; }
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now; if (emptyBeepCd > 0) emptyBeepCd -= dt;
    if (hitFlashTimer > 0) { hitFlashTimer -= dt; if (hitFlashTimer <= 0) $('crosshair').classList.remove('hit-flash'); }


    const maxX = Math.max(1, W / 2 - 32), maxY = Math.max(1, H / 2 - 42);
    if (viewMode === '2d') {
      const nx = aimX / maxX, ny = aimY / maxY;
      const s2dMult = (save.sens2d || 100) / 100;
      if (Math.abs(nx) > 0.06) {
        const tx = (Math.abs(nx) - 0.06) / 0.94;
        lon = Math.max(-55, Math.min(55, lon + Math.sign(nx) * (tx * 0.55 + Math.pow(tx, 1.4) * 0.45) * 78 * s2dMult * dt));
      }
      if (Math.abs(ny) > 0.06) {
        const ty = (Math.abs(ny) - 0.06) / 0.94;
        lat = Math.max(-22, Math.min(22, lat - Math.sign(ny) * (ty * 0.55 + Math.pow(ty, 1.4) * 0.45) * 42 * s2dMult * dt));
      }
      if (!isDown) { const r = 1 - Math.exp(-6.5 * dt); aimX *= (1 - r); aimY *= (1 - r); }
    } else {
      const nx = aimX / maxX, ny = aimY / maxY;
      if (Math.abs(nx) > 0.06) {
        const tx = (Math.abs(nx) - 0.06) / 0.94;
        lon = normLon(lon + Math.sign(nx) * (tx * 0.5 + Math.pow(tx, 1.4) * 0.5) * 82 * dt);
      }
      if (Math.abs(ny) > 0.06) {
        const ty = (Math.abs(ny) - 0.06) / 0.94;
        lat = Math.max(-42, Math.min(42, lat - Math.sign(ny) * (ty * 0.5 + Math.pow(ty, 1.4) * 0.5) * 46 * dt));
      }
      if (!isDown) { const r = 1 - Math.exp(-6.5 * dt); aimX *= (1 - r); aimY *= (1 - r); }
    }

    if (reloading) {
      const p = Math.min(1, (now - reloadStart) / getReloadMs());
      const pct = (p * 100) + '%';
      $('reload-bar').style.setProperty('--prog', pct);
      $('ch-reload').style.setProperty('--prog', pct);
      if ($('coffee-fill')) {
        const startRatio = ammo / CFG.maxAmmo;
        $('coffee-fill').style.height = ((startRatio + (1 - startRatio) * p) * 100) + '%';
      }
      if (p >= 1) {
        reloading = false; ammo = CFG.maxAmmo;
        $('reload-bar').style.setProperty('--prog', '0%');
        $('ch-reload').style.setProperty('--prog', '0%');
        renderAmmo();
      }
    }

    const hovered = drawScene(dt);
    if (rageBannerTimer > 0) {
      rageBannerTimer -= dt;
      ctx.save(); ctx.font = '900 24px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#ffbe0b'; ctx.shadowColor = '#ff1e42'; ctx.shadowBlur = 18;
      ctx.fillText('😱 АВРАЛ! ПЯТНИЦА 17:55! +17с · KPI x1.5 😱', W / 2, H * 0.24);
      ctx.restore();
    }
    if (powerBannerTimer > 0) {
      powerBannerTimer -= dt;
      ctx.save(); ctx.font = '900 22px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillStyle = '#e0aaff'; ctx.shadowColor = '#9d4edd'; ctx.shadowBlur = 18;
      ctx.fillText('⚡ МОЩНЫЕ АРГУМЕНТЫ! УРОН ×2 (12с) ⚡', W / 2, H * 0.31);
      ctx.restore();
    }
    if (playing) {
      if (berserkTimer > 0) {
        berserkTimer = Math.max(0, berserkTimer - dt);
        updateBerserkUI();
        if (tutMode && tutStep === 5 && berserkTimer <= 0) {
          setTutStep(6);
        }
      } else if (berserkCharge > 0 && !tutMode) {
        berserkCharge = Math.max(0, berserkCharge - 3.2 * dt);
        updateBerserkUI();
      }

      if (tutMode && ((tutStep === 5 && berserkTimer > 0) || tutStep === 7)) {
        spawnTimer -= dt;
        const maxTutT = tutStep === 7 ? (viewMode === '3d' ? 10 : 8) : 8;
        if (spawnTimer <= 0 && targets.length < maxTutT) {
          spawnTarget(-1, 1, tutStep === 5);
          spawnTimer = tutStep === 7 ? 0.6 : 0.35;
        }
      }

      if (!tutMode) {
        timeLeft -= dt;
        roundElapsed += dt;
        if (!testMode && !powerArgsUsed && getLvlNum() >= 6 && roundElapsed > 80) {
          powerArgsUsed = true;
          powerArgsTimer = 12.0;
          powerBannerTimer = 2.2;
          $('crosshair').classList.add('power-args');
          GameSFX.bonus();
        }
        if (powerArgsTimer > 0) {
          powerArgsTimer = Math.max(0, powerArgsTimer - dt);
          if ($('ch-power-txt')) $('ch-power-txt').textContent = `⚡ ${powerArgsTimer.toFixed(1)}с`;
          if (powerArgsTimer <= 0) $('crosshair').classList.remove('power-args');
        }
        if (timeLeft <= 0) { finishRound(); return; }
        updateHUD();

        // Часы на арене (с 6 ур., без лимита на катку): проверка шанса 1/5 каждые 5 сек после старта или убийства часов
        if (hasBonusFeatures() && !targets.some(x => x.type === 'clock')) {
          clockCheckTimer -= dt;
          if (clockCheckTimer <= 0) {
            if (Math.random() < 0.2) {
              spawnTarget(-1, 1, 'clock');
            } else {
              clockCheckTimer = 5.0;
            }
          }
        }

        spawnTimer -= dt;
        const skill = save.skillFactor || 1.0;
        const baseMax = viewMode === '3d' ? 12 : 9;
        const maxT = berserkTimer > 0 ? (baseMax + 5) : Math.round(baseMax * Math.min(1.35, 0.9 + skill * 0.15));
        const interval = berserkTimer > 0
          ? 0.25
          : ((viewMode === '3d' ? 0.48 : 0.68) / (0.9 + skill * 0.15));
        if (spawnTimer <= 0 && targets.length < maxT) {
          spawnTarget(-1, 1, berserkTimer > 0);
          spawnTimer = interval;
        }
      }

      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i];
        if (t.staggered) {
          t.staggerTimer -= dt;
          if (t.staggerTimer <= 0) {
            t.staggered = false;
            if (tutMode && tutStep === 3) {
              t.staggerUsed = false;
              t.hp = t.maxHp;
              t.hits = 0;
            }
          }
          continue;
        }

        if (!t.isBoss && t.type !== 'clock' && (!tutMode || tutStep === 7)) {
          t.life -= dt;
          if (t.life <= 0) t.fading = true;
        }
        if (t.fading) {
          t.scale -= dt * 1.8;
          if (t.scale <= 0.04) { targets.splice(i, 1); continue; }
        } else {
          t.scale = Math.min(1, t.scale + dt * 1.4);
        }
        if (tutMode && tutStep !== 5 && tutStep !== 7) continue;
        t.phase = (t.phase || 0) + (t.waveFreq || 2.5) * dt;
        const waveVy = t.waveAmp ? Math.cos(t.phase) * t.waveAmp : 0;
        if (t.jukeCd && t.jukeCd < 50) {
          t.jukeCd -= dt;
          if (t.jukeCd <= 0) {
            t.vLon = -t.vLon;
            t.vLat = -t.vLat;
            t.jukeCd = 2.6 + Math.random() * 1.4;
          }
        }
        if (t.isBoss && t.abilityCd > 0) {
          t.abilityCd -= dt;
          if (t.abilityCd <= 0) {
            if (t.bossKind === 'bastion' && t.maxShield > 0) {
              t.shield = Math.min(t.maxShield, t.shield + Math.ceil(t.maxShield * 0.35));
              t.abilityCd = 6.0;
              popups.push({ lon: t.lon, lat: t.lat + 5, text: '🛡 +ЩИТ', col: '#00b4ff', life: 0.7 });
            } else if (t.bossKind === 'summoner' && targets.length < 15) {
              t.abilityCd = 5.0;
              for (let m = 0; m < 2; m++) {
                targets.push({
                  lon: viewMode === '2d' ? t.lon + (m ? 6 : -6) : normLon(t.lon + (m ? 7 : -7)),
                  lat: t.lat + (m ? 4 : -4), type: 'normal', isBoss: false, hits: 0, fading: false,
                  spr: spriteBank.normals[0], hp: 10, maxHp: 10, hitFlash: 0, scale: 0.2, size: 74,
                  vLon: t.vLon * (m ? 1.1 : -1.1), vLat: (m ? 8 : -8),
                  waveAmp: 8, waveFreq: 2.4, phase: m * 2, jukeCd: 99, life: 14
                });
              }
              popups.push({ lon: t.lon, lat: t.lat + 5, text: '👥 СРОЧНЫЙ СОЗВОН!', col: '#00ff88', life: 0.75 });
            }
          }
        }

        // Начиная с 7-го уровня красные цели слегка подтягиваются в сторону прицела, пытаясь поймать выстрел
        if (t.type === 'zero' && !tutMode && !testMode && getLvlNum() >= 7) {
          const f = (H / 2) / Math.tan(rad(FOV / 2));
          const aimLon = viewMode === '2d'
            ? (lon + (aimX / f) * (180 / Math.PI))
            : normLon(lon + (aimX / f) * (180 / Math.PI));
          const aimLat = lat - (aimY / f) * (180 / Math.PI);
          const toAimLon = viewMode === '2d' ? (aimLon - t.lon) : diffLon(aimLon, t.lon);
          const toAimLat = aimLat - t.lat;
          const dist = Math.hypot(toAimLon, toAimLat);
          if (dist > 1 && dist < 55) {
            const baseSpd = Math.max(8, Math.hypot(t.vLon, t.vLat));
            const desiredVx = (toAimLon / dist) * baseSpd * 0.72;
            const desiredVy = (toAimLat / dist) * baseSpd * 0.72;
            const pull = Math.min(1, 0.85 * dt);
            t.vLon += (desiredVx - t.vLon) * pull;
            t.vLat += (desiredVy - t.vLat) * pull;
          }
        }

        if (viewMode === '2d') {
          t.lon += t.vLon * dt;
          t.lat += (t.vLat + waveVy) * dt;
          if (t.lon < -72 || t.lon > 72) t.vLon *= -1;
          if (t.lat < -26 || t.lat > 26) t.vLat *= -1; t.lat = Math.max(-26, Math.min(26, t.lat));
        } else {
          t.lon = normLon(t.lon + t.vLon * dt);
          t.lat = Math.max(-35, Math.min(35, t.lat + (t.vLat + waveVy) * dt));
        }
      }

      // Мерцание «Удалёнщиков» (с 18-го уровня)
      targets.forEach(t => {
        if (t.isGhost) {
          t.ghostTimer = (t.ghostTimer || 0) + dt;
          const cycle = t.ghostTimer % 4.5;
          t.ghostHidden = cycle > 3.0; // 3 сек виден, 1.5 сек «Не в сети»
        }
      });

      // Слияние целей (12+ ур.: Отдел x3; 25+ ур.: Совет Директоров x5)
      if (!tutMode && !testMode && getLvlNum() >= 12 && (save.winStreak || 0) >= 2 && spriteBank.twins) {
        for (let i = targets.length - 1; i >= 1; i--) {
          const a = targets[i];
          const canBeBoard = getLvlNum() >= 25 && a.isTwin && !a.isBoard;
          if (a.type !== 'normal' || a.isBoss || (a.isTwin && !canBeBoard) || a.fading || a.scale < 0.7) continue;
          for (let j = i - 1; j >= 0; j--) {
            const b = targets[j];
            if (b.type !== 'normal' || b.isBoss || b.isTwin || b.fading || b.scale < 0.7) continue;
            const dLon = viewMode === '2d' ? Math.abs(a.lon - b.lon) : Math.abs(diffLon(a.lon, b.lon));
            if (dLon < 4.5 && Math.abs(a.lat - b.lat) < 4.5 && !a.mergeChecked) {
              a.mergeChecked = true;
              if (Math.random() < 0.125) {
                const multM = canBeBoard ? 2 : 3;
                const twinHp = Math.max(3, (a.maxHp + b.maxHp) * multM);
                const twinSh = Math.max(2, Math.round(twinHp / 1.5));
                a.isTwin = true;
                if (canBeBoard) { a.isBoard = true; a.timeBonus = 16; }
                a.spr = spriteBank.twins[0];
                a.maxHp = twinHp; a.hp = twinHp;
                a.maxShield = twinSh; a.shield = twinSh;
                a.size *= canBeBoard ? 1.18 : 1.32;
                a.vLon *= 0.5; a.vLat *= 0.5;
                a.life = 30;
                targets.splice(j, 1);
                i--;
                popups.push({ lon: a.lon, lat: a.lat, text: canBeBoard ? '👑 СОВЕТ ДИРЕКТОРОВ x5!' : '📋 ОБЩИЙ ОТЧЁТ x3!', col: canBeBoard ? '#ffbe0b' : '#c77dff', life: 1.15 });
                break;
              }
            }
          }
        }
      }

      if (hovered && !reloading && (ammo > 0 || berserkTimer > 0)) {
        $('crosshair').classList.add('locking');
        if (lockTarget === hovered) {
          lockTime += dt * 1000;
          if (lockTime >= getLockMs()) {
            shoot(hovered);
            lockTarget = null;
            lockTime = 0;
          }
        } else {
          lockTarget = hovered;
          lockTime = 0;
        }
      } else {
        if (hovered && ammo === 0 && !reloading && emptyBeepCd <= 0) {
          GameSFX.empty();
          emptyBeepCd = 0.45;
        }
        $('crosshair').classList.remove('locking');
        lockTarget = null;
        lockTime = 0;
      }
    }
  }

  init();
})();
