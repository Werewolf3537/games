(() => {
  const CFG = window.loadGameConfig();
  const FOV = 75;
  const glCvs = document.getElementById('gl-canvas');
  const cvs = document.getElementById('game-canvas'), ctx = cvs.getContext('2d');
  let W = innerWidth, H = innerHeight, lon = 0, lat = 0, aimX = 0, aimY = 0;
  let isDown = false, px = 0, py = 0, score = 0, combo = 1, timeLeft = CFG.roundTime;
  let ammo = CFG.maxAmmo, reloading = false, reloadStart = 0, playing = false;
  let viewMode = localStorage.getItem('view_mode') || '3d';
  let lockTarget = null, lockTime = 0, lastFrame = 0, spawnTimer = 0;
  let shake = 0, emptyBeepCd = 0, glState = null;

  // Сохраняемый профиль игрока в кэше браузера
  let save = Object.assign({
    name: 'Игрок_' + Math.floor(100 + Math.random() * 899),
    totalXp: 0, wallet: 0, unlockedLvl: 1, selLvl: 1, diff: 0,
    upg: { dmg: 1, reload: 1, fire: 1 }
  }, JSON.parse(localStorage.getItem('neon_save') || 'null') || {});
  const targets = [], particles = [], popups = [];
  let panoHolder = GameAssets.loadPano(CFG, viewMode, () => {
    if (glState && glState.upload) glState.upload();
  });
  let spriteBank = GameAssets.loadTargets(CFG);

  function reloadAssets() {
    panoHolder = GameAssets.loadPano(CFG, viewMode, () => {
      if (glState && glState.upload) glState.upload();
    });
    if (glState && glState.upload) glState.upload();
    spriteBank = GameAssets.loadTargets(CFG);
  }
  const $ = id => document.getElementById(id);
  const normLon = a => ((a % 360) + 360) % 360;
  const diffLon = (a, b) => ((a - b + 540) % 360) - 180;
  const rad = d => d * Math.PI / 180;
  const saveState = () => localStorage.setItem('neon_save', JSON.stringify(save));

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
    $('ammo-box').style.borderColor = acc;
    return u;
  }

  window.addEventListener('message', e => {
    if (e.data?.type === 'LIVE_CFG' && e.data.cfg) {
      Object.assign(CFG, e.data.cfg);
      localStorage.setItem('neon_game_cfg', JSON.stringify(CFG));
      applyDeviceUI();
      reloadAssets();
      renderMenu();
      $('goal-score').textContent = getGoalScore();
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
gl.getUniformLocation(pr, 'tanFov') };
  }
  function init() {
    if (window.WebApp) {
      window.WebApp.ready();
      const u = window.WebApp.initDataUnsafe?.user;
      if (u?.first_name && !localStorage.getItem('neon_name_custom')) save.name = u.first_name;
    }
    initWebGL(); resize(); setupControls(); setupUI();
    renderMenu(); renderAmmo();
    requestAnimationFrame(loop);
  }

  function resize() {
    W = cvs.width = glCvs.width = innerWidth;
    H = cvs.height = glCvs.height = innerHeight;
    applyDeviceUI();
    if (glState) glState.gl.viewport(0, 0, W, H);
  }

  function getCurLvl() { return CFG.levels[(save.selLvl || 1) - 1] || CFG.levels[0]; }
  function getCurDiff() { return CFG.difficulties[save.diff || 0] || CFG.difficulties[0]; }
  function getReloadMs() { return Math.max(650, CFG.baseReloadMs - (save.upg.reload - 1) * 240); }
  function getLockMs() { return Math.max(55, CFG.baseLockMs - (save.upg.fire - 1) * 14); }
  function getGoalScore() { return Math.round(getCurLvl().targetScore * getCurDiff().reqMult); }

  // Симуляция активности бота по заданному числу заходов в день
  function updateBotProgress() {
    if (!CFG.bot?.enabled) return 0;
    const now = Date.now();
    if (!save.botLastTick) { save.botLastTick = now; save.botXp = save.botXp || 1800; saveState(); return save.botXp; }
    const runsPerDay = Math.max(0, Number(CFG.bot.runsPerDay) || 0);
    if (runsPerDay > 0) {
      const intervalMs = 86400000 / runsPerDay;
      const elapsed = now - save.botLastTick;
      const runs = Math.floor(elapsed / intervalMs);
      if (runs > 0) {
        const cappedRuns = Math.min(runs, 15);
        for (let i = 0; i < cappedRuns; i++) {
          const mult = 0.75 + Math.random() * 0.55;
          save.botXp = (save.botXp || 1800) + Math.round((CFG.bot.avgScorePerRun || 2400) * mult);
        }
        save.botLastTick += runs * intervalMs;
        saveState();
      }
    }
    return save.botXp || 1800;
  }

  function renderMenu() {
    const botXp = updateBotProgress();
    const diff = getCurDiff();
    if (!playing && $('result-banner').classList.contains('hidden')) {
      $('modal-title').textContent = CFG.gameTitle || 'NEON SPIRIT 360';
    }
    $('diff-badge').textContent = diff.title;
    $('player-name').value = save.name;
    $('wallet-pts').textContent = save.wallet;

    // Кнопки уровней 1..5
    const lGrid = $('lvl-grid'); lGrid.innerHTML = '';
    CFG.levels.forEach(l => {
      const b = document.createElement('button');
      b.textContent = 'Ур. ' + l.id;
      b.disabled = l.id > save.unlockedLvl;
      b.classList.toggle('active', l.id === save.selLvl);
      b.onclick = () => { save.selLvl = l.id; saveState(); renderMenu(); };
      lGrid.appendChild(b);
    });

    // Магазин прокачки
    const uList = $('upg-list'); uList.innerHTML = '';
    Object.entries(CFG.upgrades).forEach(([key, u]) => {
      const cur = save.upg[key] || 1;
      const cost = u.baseCost + (cur - 1) * u.stepCost;
      const row = document.createElement('div'); row.className = 'upg-item';
      const isMax = cur >= u.maxLvl;
      row.innerHTML = `<span>${u.name} (Ур.${cur}/${u.maxLvl})</span>`;
      const btn = document.createElement('button');
      btn.textContent = isMax ? 'МАКС' : `${cost} оч.`;
      btn.disabled = isMax || save.wallet < cost;
      btn.onclick = () => {
        if (save.wallet >= cost && !isMax) {
          save.wallet -= cost; save.upg[key] = cur + 1;
          GameSFX.bonus(); saveState(); renderMenu();
        }
      };
      row.appendChild(btn); uList.appendChild(row);
    });

    // Таблица лидеров (накопительный рейтинг игрока + бот)
    const rows = [
      { name: save.name, xp: save.totalXp, me: true },
      { name: CFG.bot.name, xp: botXp, me: false }
    ].sort((a, b) => b.xp - a.xp);
    const lb = $('lb-list'); lb.innerHTML = '';
    rows.forEach((r, idx) => {
      const d = document.createElement('div');
      d.className = 'lb-row' + (r.me ? ' me' : '');
      d.innerHTML = `<span>#${idx + 1} ${r.name}</span><b>${r.xp.toLocaleString('ru-RU')} оч.</b>`;
      lb.appendChild(d);
    });
  }

  function setupUI() {
    $('player-name').onchange = e => {
      const v = e.target.value.trim();
      if (v) { save.name = v; localStorage.setItem('neon_name_custom', '1'); saveState(); renderMenu(); }
    };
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
    document.querySelectorAll('#mode-grid button').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mode === viewMode);
      btn.onclick = () => {
        document.querySelectorAll('#mode-grid button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active'); viewMode = btn.dataset.mode;
        localStorage.setItem('view_mode', viewMode);
      };
    });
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
    cvs.addEventListener('pointerdown', e => {
      GameSFX.unlock();
      if (e.button === 2 && playing) { triggerReload(); return; }
      isDown = true; px = e.clientX; py = e.clientY;
      document.body.style.cursor = 'none';
    });
    window.addEventListener('pointermove', e => {
      if (!isDown) return;
      const maxX = W / 2 - 32, maxY = H / 2 - 42;
      aimX = Math.max(-maxX, Math.min(maxX, aimX + (e.clientX - px) * 1.15));
      aimY = Math.max(-maxY, Math.min(maxY, aimY + (e.clientY - py) * 1.15));
      px = e.clientX; py = e.clientY;
    });
    window.addEventListener('pointerup', () => { isDown = false; document.body.style.cursor = ''; });
    window.addEventListener('keydown', e => {
      if ((e.code === 'Space' || e.code === 'KeyR') && playing) triggerReload();
    });

    $('btn-start').onclick = () => { GameSFX.unlock(); startGame(); };
    $('btn-settings').onclick = () => {
      playing = false; document.body.style.cursor = '';
      renderMenu(); $('overlay').classList.remove('hidden');
    };
    $('btn-sound').onclick = () => {
      GameSFX.muted = !GameSFX.muted;
      $('btn-sound').textContent = GameSFX.muted ? '🔇' : '🔊';
    };
    $('ammo-box').onclick = e => { e.stopPropagation(); GameSFX.unlock(); triggerReload(); };
  }

  function startGame() {
    score = 0; combo = 1; timeLeft = CFG.roundTime; ammo = CFG.maxAmmo; reloading = false;
    lon = 0; lat = 0; aimX = 0; aimY = 0;
    targets.length = 0; particles.length = 0; popups.length = 0;
    $('goal-score').textContent = getGoalScore();
    $('overlay').classList.add('hidden'); $('result-banner').classList.add('hidden');
    updateHUD(); renderAmmo(); playing = true;
  }

  function triggerReload() {
    if (reloading || ammo === CFG.maxAmmo) return;
    reloading = true; reloadStart = performance.now();
    GameSFX.reload(getReloadMs() / 1000); renderAmmo();
  }

  function renderAmmo() {
    const slots = $('ammo-slots'), box = $('ammo-box'), ch = $('crosshair');
    slots.innerHTML = '';
    for (let i = 0; i < CFG.maxAmmo; i++) {
      const d = document.createElement('div');
      const isEmpty = i >= ammo, isLow = !isEmpty && ammo <= 2;
      d.className = 'bullet' + (isEmpty ? ' empty' : (isLow ? ' low' : ''));
      slots.appendChild(d);
    }
    const isLow = ammo > 0 && ammo <= 2 && !reloading;
    box.classList.toggle('low-ammo', isLow);
    box.classList.toggle('empty-warn', ammo === 0 && !reloading);
    ch.classList.toggle('low-ammo', isLow);
    ch.classList.toggle('reloading', reloading);
    ch.classList.toggle('disabled', reloading || ammo <= 0);
    $('ammo-count').textContent = reloading ? '...' : `${ammo} / ${CFG.maxAmmo}`;
  }

  function spawnTarget() {
    const lvl = getCurLvl(), diff = getCurDiff();
    const u = applyDeviceUI();
    const r = Math.random();
    let type = 'normal';
    if (r < 0.14) type = 'clock';
    else if (r < 0.14 + lvl.zeroChance) type = 'zero';

    const poolSpr = type === 'clock' ? spriteBank.clocks : (type === 'zero' ? spriteBank.zeros : spriteBank.normals);
    const sprHolder = poolSpr[Math.floor(Math.random() * poolSpr.length)];
spriteBank.normals.length)]);

    const maxHp = (type === 'zero' || type === 'clock') ? 1 : Math.max(1, Math.round(lvl.baseHp * diff.hpMult));
    const baseSz = (type === 'clock' ? 78 : 92) * (u.targetScale || 1);
    const spd = lvl.speedMult;

    if (viewMode === '2d') {
      targets.push({
        lon: -68 + Math.random() * 136, lat: -24 + Math.random() * 48,
        type, spr: sprHolder, hp: maxHp, maxHp, hitFlash: 0, scale: 0.05, size: baseSz,
        vLon: (Math.random() - 0.5) * 48 * spd, vLat: (Math.random() - 0.5) * 24 * spd, life: 6.5
      });
      return;
    }
    const side = Math.random() < 0.5 ? -1 : 1;
    const tLon = normLon(lon + side * (30 + Math.random() * 150));
    const tLat = -22 + Math.random() * 48;
    const dir = Math.random() < 0.5 ? -1 : 1;
    targets.push({
      lon: tLon, lat: tLat, type, spr: sprHolder, hp: maxHp, maxHp, hitFlash: 0,
      scale: 0.05, size: baseSz,
      vLon: dir * (20 + Math.random() * 10) * spd, vLat: (Math.random() - 0.5) * 10 * spd, life: 8.5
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
    if (reloading || ammo <= 0) return;
    ammo--; renderAmmo(); shake = 30;
    const dmg = save.upg.dmg || 1;
    const mult = getCurDiff().scoreMult;

    if (t.type === 'zero') {
      combo = 1; GameSFX.zero(); spawnBurst(t);
      popups.push({ lon: t.lon, lat: t.lat, text: 'СБРОС x1', col: '#ff2a55', life: 1.0 });
      targets.splice(targets.indexOf(t), 1); updateHUD();
      return;
    }

    t.hp -= dmg;
    t.hitFlash = 0.14;
    if (t.hp > 0) {
      GameSFX.shoot(combo);
      popups.push({ lon: t.lon, lat: t.lat, text: `-${dmg} HP`, col: '#ffffff', life: 0.75 });
      return;
    }

    spawnBurst(t);
    const pts = Math.round((t.type === 'clock' ? 200 : 100 * t.maxHp) * combo * mult);
    score += pts; combo = Math.min(8, combo + 1);
    if (t.type === 'clock') {
      timeLeft = Math.min(CFG.roundTime + 15, timeLeft + 4); GameSFX.bonus();
      popups.push({ lon: t.lon, lat: t.lat, text: `+${pts} (+4с)`, col: '#ffbe0b', life: 1.0 });
    } else {
      GameSFX.shoot(combo);
      popups.push({ lon: t.lon, lat: t.lat, text: `+${pts}`, col: '#00f5d4', life: 1.0 });
    }
    targets.splice(targets.indexOf(t), 1); updateHUD();
  }

  function finishRound() {
    playing = false; timeLeft = 0; document.body.style.cursor = '';
    save.totalXp += score;
    save.wallet += score;

    const goal = getGoalScore();
    const passed = score >= goal;
    let msg = `Заработано: <b>+${score}</b> оч. (в общий рейтинг и кошелёк).<br>`;

    if (passed) {
      if (save.selLvl < CFG.levels.length) {
        save.unlockedLvl = Math.max(save.unlockedLvl, save.selLvl + 1);
        save.selLvl = save.selLvl + 1;
        msg += `Цель <b>${goal}</b> выполнена! Открыт <b>Уровень ${save.selLvl}</b>.`;
      } else if (save.diff < CFG.difficulties.length - 1) {
        save.diff += 1; save.unlockedLvl = 1; save.selLvl = 1;
        msg += `Круг пройден! Открыта сложность <b>${getCurDiff().title}</b> (враги сильнее, очков больше)!`;
      } else {
        msg += `Максимальный круг пройден! Побивайте рекорды на любом уровне.`;
      }
    } else {
      msg += `До прохождения уровня нужно <b>${goal}</b> оч. Улучшите оружие и попробуйте снова!`;
    }

    saveState(); renderMenu();
    $('modal-title').textContent = passed ? 'УРОВЕНЬ ПРОЙДЕН!' : 'ВРЕМЯ ВЫШЛО';
    $('result-banner').innerHTML = msg;
    $('result-banner').classList.remove('hidden');
    $('overlay').classList.remove('hidden');
  }

  function updateHUD() {
    $('score').textContent = score; $('combo').textContent = combo;
    $('nixie-timer').textContent = String(Math.ceil(timeLeft)).padStart(2, '0');
  }

  function drawBg() {
    if (viewMode === '3d' && glState) {
      glCvs.style.display = 'block';
      const { gl, res, rot, tanFov } = glState;
      gl.uniform2f(res, W, H); gl.uniform2f(rot, rad(lon), rad(lat));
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
          ctx.shadowColor = t.hitFlash > 0 ? '#fff' : (t.type === 'clock' ? '#ffbe0b' : (t.type === 'zero' ? '#ff0055' : '#00f5d4'));
          ctx.shadowBlur = t.hitFlash > 0 ? 28 : 16;
          ctx.drawImage(t.spr.img, pr.x - sz / 2, pr.y - sz / 2, sz, sz);
          // Полоска здоровья для бронированных целей (HP > 1)
          if (t.maxHp > 1 && t.scale > 0.5) {
            const bw = sz * 0.7, bh = 5, bx = pr.x - bw / 2, by = pr.y - sz * 0.58;
            ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
            ctx.fillStyle = '#ff2a85';
            ctx.fillRect(bx, by, bw * Math.max(0, t.hp / t.maxHp), bh);
          }
          ctx.restore();
          if (Math.hypot(pr.x - chX, pr.y - chY) < sz * 0.45) hovered = t;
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
    const dt = Math.min(0.05, (now - lastFrame) / 1000 || 0.016);
    lastFrame = now; if (emptyBeepCd > 0) emptyBeepCd -= dt;

    const maxX = Math.max(1, W / 2 - 32), maxY = Math.max(1, H / 2 - 42);
    if (viewMode === '2d') {
      if (!isDown) { const r = 1 - Math.exp(-6.5 * dt); aimX *= (1 - r); aimY *= (1 - r); }
      const f = 1 - Math.exp(-5.5 * dt);
      lon += ((aimX / maxX) * 55 - lon) * f;
      lat += (-(aimY / maxY) * 22 - lat) * f;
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
      if (p >= 1) {
        reloading = false; ammo = CFG.maxAmmo;
        $('reload-bar').style.setProperty('--prog', '0%');
        $('ch-reload').style.setProperty('--prog', '0%');
        renderAmmo();
      }
    }

    const hovered = drawScene(dt);
    if (playing) {
      timeLeft -= dt;
      if (timeLeft <= 0) { finishRound(); return; }
      updateHUD();
      spawnTimer -= dt;
      const maxT = viewMode === '3d' ? 10 : 7;
      const interval = viewMode === '3d' ? 0.6 : 0.85;
      if (spawnTimer <= 0 && targets.length < maxT) { spawnTarget(); spawnTimer = interval; }

      for (let i = targets.length - 1; i >= 0; i--) {
        const t = targets[i];
        t.life -= dt; t.scale = Math.min(1, t.scale + dt * 1.4);
        if (viewMode === '2d') {
          t.lon += t.vLon * dt;
          t.lat += t.vLat * dt;
          if (t.lon < -72 || t.lon > 72) t.vLon *= -1;
          if (t.lat < -26 || t.lat > 26) t.vLat *= -1;
        } else {
          t.lon = normLon(t.lon + t.vLon * dt);
          t.lat = Math.max(-35, Math.min(35, t.lat + t.vLat * dt));
        }
        if (t.life <= 0) targets.splice(i, 1);
      }

      if (hovered && !reloading && ammo > 0) {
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
