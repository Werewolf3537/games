(() => {
  const cvs = document.getElementById('c'), ctx = cvs.getContext('2d');
  const LB_URL = ['https:/', 'functions.yandexcloud.net', 'd4e8ct9do3ofenu2cg1p'].join('/');
  const cols = ['#38bdf8', '#f59e0b', '#ec4899', '#10b981', '#a855f7'];

  let W = 0, H = 0, playing = false, score = 0, combo = 1, rings = [], lvl = 1, hitsInLvl = 0;
  let tLast = 0, spawnCd = 0, msg = '', msgCol = '#38bdf8', msgT = 0, skill = 1.0, streak = 0;
  let cx = 0, cy = 0, tx = 0, ty = 0;
  let lvlPauseT = 0, introQueue = [], shockT = 0, activeMode = 1;
  let trackIdx = 0, trackTimeLeft = 0, trackTotalTime = 70, energy = 50, trackHits = 0, trackBreak = false;
  let selectedLvl = 1, aimAlert = { text: '', col: '#ef4444', t: 0 };
  let tutState = { lvl1Hits: 0, seenDbl: false, seenFast: false, seenTrap: false, zapHits: 0, swipeHits: 0 };
  const swipeDirs = ['up', 'down', 'left', 'right'];
  let ptrDown = null, hoverSwipe = null;

  const wa = window.WebApp;
  function lockSheet() {
    if (wa) {
      wa.ready?.(); wa.expand?.();
      wa.disableVerticalSwipes?.(); wa.enableClosingConfirmation?.();
    }
    const trap = document.getElementById('ios-scroll-trap');
    if (trap && trap.scrollTop < 1) trap.scrollTop = 2;
  }
  lockSheet();

  let save = Object.assign({
    uid: 'nb_' + Math.random().toString(36).slice(2, 9),
    name: '',
    best: 0, bestLvl: 1, lastResetEpoch: 0
  }, JSON.parse(localStorage.getItem('nb_save') || 'null') || {});
  if (/^Игрок_\d+$/.test(save.name)) save.name = '';
  const saveState = () => localStorage.setItem('nb_save', JSON.stringify(save));

  function getMaxUser() {
    const direct = window.WebApp?.initDataUnsafe?.user || window.parent?.WebApp?.initDataUnsafe?.user;
    if (direct) return direct;
    try {
      const q = new URLSearchParams(location.search || location.hash.replace(/^#/, '?'));
      const raw = q.get('WebAppData') || q.get('tgWebAppData');
      if (raw) {
        const uStr = new URLSearchParams(raw).get('user');
        if (uStr) return JSON.parse(uStr);
      }
    } catch (e) {}
    return null;
  }

  function applyMaxUser() {
    const u = getMaxUser();
    if (!u) return false;
    let upd = false;
    if (u.id && save.uid !== 'max_' + u.id) { save.uid = 'max_' + u.id; upd = true; }
    const raw = u.first_name ? (u.first_name + (u.last_name ? ' ' + u.last_name : '')) : (u.username ? '@' + String(u.username).replace(/^@/, '') : '');
    const mName = raw.trim().slice(0, 14);
    if (mName && !localStorage.getItem('nb_name_custom') && save.name !== mName) {
      save.name = mName; upd = true;
    }
    if (upd) {
      saveState();
      const inp = document.getElementById('in-name');
      if (inp) { inp.value = save.name; inp.style.borderColor = ''; }
    }
    return upd;
  }
  applyMaxUser();
  saveState();
  selectedLvl = Math.max(1, save.bestLvl || 1);
  let onlineTop = [];

  function getPlayBounds() {
    const mob = W <= 768;
    const minX = mob ? W * 0.16 : W * 0.24;
    const maxX = W - minX;
    const minY = mob ? H * 0.40 : H * 0.35;
    const maxY = mob ? H * 0.74 : H * 0.72;
    return { minX, maxX, minY, maxY };
  }

  function pickTargetPos() {
    const b = getPlayBounds();
    tx = b.minX + Math.random() * Math.max(10, b.maxX - b.minX);
    ty = b.minY + Math.random() * Math.max(10, b.maxY - b.minY);
  }

  function resize() {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = innerWidth; H = innerHeight;
    cvs.width = Math.round(W * dpr); cvs.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const b = getPlayBounds();
    if (!cx) { cx = W / 2; cy = (b.minY + b.maxY) / 2; pickTargetPos(); }
    BeatFX.initSpace(W, H);
  }
  window.addEventListener('resize', resize); resize();

  function adapt(good, perf) {
    if (good) {
      streak = Math.max(1, streak + 1);
      // Повышение скорости происходит только на переходе уровней; внутри уровня лишь мягко возвращаем сниженный темп к норме
      if (skill < 1.0) skill = Math.min(1.0, skill + (perf ? 0.025 : 0.015));
    } else {
      streak = Math.min(-1, streak - 1);
      const drop = streak <= -2 ? 0.09 : 0.05;
      skill = Math.max(0.68, skill - drop);
    }
  }

  function showMsg(txt, col = '#38bdf8') { msg = txt; msgCol = col; msgT = 0.75; }

  function getLvlGoal() { return 16; }

  function getRingSpeed(mult = 1) {
    const effLvl = lvl <= 5 ? 1 : (5 + trackIdx);
    const lvlFactor = effLvl <= 5 ? 1.0 : Math.pow(1.03, effLvl - 5);
    return 112 * lvlFactor * skill * mult;
  }

  function getHitWin() {
    const effLvl = lvl <= 5 ? 1 : (5 + trackIdx);
    const lvlFactor = effLvl <= 5 ? 1.0 : Math.pow(0.988, effLvl - 5);
    return Math.max(68, Math.round(128 * lvlFactor));
  }

  function isRingZapping(r) {
    return Boolean(r.hasZap && r.r > r.zapOffR);
  }

  function spawnRing() {
    const targetR = Math.max(34, Math.min(W, H) * 0.105);
    const startR = Math.max(targetR + 135, Math.max(W, H) * 0.24);
    if (rings.some(existing => Math.abs(existing.r - startR) < 60)) return;

    const mode = lvl <= 5 ? lvl : activeMode;
    let ring = {
      r: startR,
      spd: getRingSpeed(1),
      col: cols[Math.floor(Math.random() * cols.length)],
      hits: 1,
      trap: false,
      fast: false,
      hasZap: false,
      zapPhase: 0.55 + Math.random() * 0.6 // стартует с паузы, чтобы игрок увидел цикл
    };

    if (mode === 1) {
      // Уровень 1: обычные кольца
    } else if (mode === 2) {
      // Уровень 2: знакомство с двойными кольцами
      if (!tutState.seenDbl || Math.random() < 0.55) {
        ring.hits = 2;
        ring.col = '#f59e0b';
        ring.spd = getRingSpeed(0.88);
        if (!tutState.seenDbl) { tutState.seenDbl = true; ring.hintTag = 'dbl'; }
      }
    } else if (mode === 3) {
      // Уровень 3: знакомство с быстрыми кольцами
      if (!tutState.seenFast || Math.random() < 0.5) {
        ring.fast = true;
        ring.col = '#ec4899';
        ring.spd = getRingSpeed(1.16);
        if (!tutState.seenFast) { tutState.seenFast = true; ring.hintTag = 'fast'; }
      }
    } else if (mode === 4) {
      // Уровень 4: ловушки (только если рядом в радиусе 155px нет обычного кольца, чтобы не путать игрока)
      const safeForTrap = !rings.some(x => !x.trap && Math.abs(x.r - startR) < 155);
      if (safeForTrap && (!tutState.seenTrap || Math.random() < 0.32)) {
        ring.trap = true;
        ring.col = '#ef4444';
        ring.spd = getRingSpeed(0.92);
        if (!tutState.seenTrap) { tutState.seenTrap = true; ring.hintTag = 'trap'; }
      } else if (Math.random() < 0.25) {
        ring.hits = 2; ring.col = '#f59e0b'; ring.spd = getRingSpeed(0.88);
      }
    } else if (mode === 5) {
      const zapProb = (lvl === 5 && tutState.zapHits < 3) ? 0.65 : 0.24;
      if (Math.random() < zapProb) {
        const baseWin = getHitWin();
        ring.hasZap = true;
        ring.spd = getRingSpeed(0.76); // замедляем кольцо с молнией, чтобы игрок успел среагировать
        ring.zapOffR = targetR + baseWin * 0.65; // ток гаснет заранее на подлёте к прицелу
        ring.col = '#fde047';
      } else if (lvl > 5 && Math.random() < 0.3) {
        ring.hits = 2; ring.col = '#f59e0b'; ring.spd = getRingSpeed(0.88);
      }
    }

    // Свайпы только одиночные и с разрывом: не генерируем, если на экране ещё летит другое (особенно двойное) кольцо
    const prevRing = rings.at(-1);
    const hasClearGap = !prevRing || (prevRing.hits === 1 && prevRing.r <= targetR + getHitWin() * 0.35);
    if (lvl > 5 && hasClearGap && !ring.trap && !ring.hasZap && ring.hits === 1) {
      if (Math.random() < Math.min(0.42, 0.24 + trackIdx * 0.02)) {
        ring.swipeDir = swipeDirs[Math.floor(Math.random() * swipeDirs.length)];
        ring.spd = getRingSpeed(0.82);
        ring.col = cols[Math.floor(Math.random() * cols.length)];
      }
    }

    rings.push(ring);
  }

  function hexRgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }

  function drawRingHalo(r, rad, win) {
    const inner = Math.max(1, rad - win), outer = rad + win;
    const g = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
    const mid = Math.max(0.05, Math.min(0.95, (rad - inner) / Math.max(1, outer - inner)));
    g.addColorStop(0, hexRgba(r.col, 0));
    g.addColorStop(Math.max(0, mid - 0.18), hexRgba(r.col, 0.24));
    g.addColorStop(mid, hexRgba(r.col, 0.52));
    g.addColorStop(Math.min(1, mid + 0.18), hexRgba(r.col, 0.24));
    g.addColorStop(1, hexRgba(r.col, 0));

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, outer, 0, 6.28); ctx.arc(cx, cy, inner, 0, 6.28, true); ctx.fill();

    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    if (r.fast) ctx.setLineDash([14, 10]);
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.28); ctx.stroke();

    ctx.strokeStyle = r.col; ctx.lineWidth = r.hits > 1 ? 6 : 4.5;
    ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.28); ctx.stroke();
    if (r.hits > 1) { ctx.beginPath(); ctx.arc(cx, cy, rad + 11, 0, 6.28); ctx.stroke(); }
    if (r.trap) { ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.arc(cx, cy, Math.max(1, rad - 8), 0, 6.28); ctx.stroke(); }
    ctx.restore();
  }

  function buildLevelIntro(targetLvl) {
    const q = [];
    if (targetLvl <= 5) {
      q.push({ text: 'ОБУЧЕНИЕ ' + targetLvl + '/5', col: '#ffffff', size: 38, t: 1.7, maxT: 1.7, burst: true, sway: true });
      const topics = {
        1: 'БАЗОВЫЙ РИТМ',
        2: 'ДВОЙНЫЕ КОЛЬЦА',
        3: 'БЫСТРЫЕ КОЛЬЦА',
        4: 'КОЛЬЦА-ЛОВУШКИ',
        5: 'ЭЛЕКТРИЧЕСКИЙ РАЗРЯД'
      };
      if (topics[targetLvl]) {
        q.push({ text: topics[targetLvl], col: '#38bdf8', size: 26, t: 1.7, maxT: 1.7, burst: false });
      }
    } else {
      const title = trackIdx === 1 ? 'ОСНОВНОЙ РЕЖИМ · ТРЕК 1' : ('ПЕРЕРЫВ ОКОНЧЕН · ТРЕК ' + trackIdx);
      q.push({ text: title, col: '#ffffff', size: 34, t: 2.0, maxT: 2.0, burst: true, sway: true });
      q.push({ text: 'ДЕРЖИ ЭНЕРГИЮ ДО КОНЦА ТРЕКА!', col: '#38bdf8', size: 22, t: 1.8, maxT: 1.8, burst: false });
    }
    q.push({ text: 'ПРИГОТОВЬСЯ!', col: '#fde047', size: 32, t: 1.5, maxT: 1.5, burst: false, sway: true });
    return q;
  }

  function startNewTrack(nextTrackNum) {
    trackBreak = false;
    document.getElementById('break-modal')?.classList.add('hidden');
    rings.forEach(r => BeatFX.spawnHit(cx, cy, Math.max(24, r.r), r.col, true));
    rings = [];
    lvl = 6;
    trackIdx = nextTrackNum;
    trackHits = 0;
    energy = 50; // как в Beat Saber: старт трека с 50% энергии
    trackTotalTime = Math.min(90, 62 + (trackIdx - 1) * 4);
    trackTimeLeft = trackTotalTime;
    spawnCd = 0.25;
    activeMode = 1 + Math.floor(Math.random() * 5);

    const reached = 5 + trackIdx;
    if (reached > (save.bestLvl || 1)) { save.bestLvl = reached; selectedLvl = reached; saveState(); }

    const bpm = Math.round(104 * Math.pow(1.03, trackIdx - 1));
    BeatFX.startMusic(bpm, trackTotalTime);

    introQueue = buildLevelIntro(6);
    lvlPauseT = introQueue.reduce((sum, step) => sum + step.t, 0);
    updateHud();
  }

  function triggerLevelTransition(nextLvl) {
    if (nextLvl > (save.bestLvl || 1)) { save.bestLvl = nextLvl; selectedLvl = nextLvl; saveState(); }
    if (nextLvl > 5) {
      startNewTrack(1);
      return;
    }
    rings.forEach(r => BeatFX.spawnHit(cx, cy, Math.max(24, r.r), r.col, true));
    rings = [];
    lvl = nextLvl;
    hitsInLvl = 0;
    spawnCd = 0.25;
    activeMode = lvl;

    introQueue = buildLevelIntro(lvl);
    lvlPauseT = introQueue.reduce((sum, step) => sum + step.t, 0);
    updateHud();
  }

  function start() {
    const inp = document.getElementById('in-name');
    const cleanName = (inp ? inp.value : save.name).trim().slice(0, 14);
    if (!cleanName) {
      if (inp) {
        inp.style.borderColor = '#ef4444';
        inp.placeholder = 'Сначала введите ваш никнейм!';
        inp.focus();
      }
      return;
    }
    if (inp) inp.style.borderColor = '';
    save.name = cleanName;
    saveState();

    lockSheet();
    const startFrom = Math.max(1, Math.min(save.bestLvl || 1, selectedLvl || 1));
    score = 0; combo = 1; hitsInLvl = 0; rings = [];
    BeatFX.fx = []; BeatFX.waves = []; spawnCd = 0.25; skill = 1.0; streak = 0; msgT = 0;
    shockT = 0; aimAlert.t = 0;
    tutState = { lvl1Hits: 0, seenDbl: false, seenFast: false, seenTrap: false, zapHits: 0, swipeHits: 0 };
    document.getElementById('break-modal')?.classList.add('hidden');

    const b = getPlayBounds();
    cx = W / 2; cy = (b.minY + b.maxY) / 2; pickTargetPos(); playing = true;
    document.getElementById('modal').classList.add('hidden');

    if (startFrom > 5) {
      startNewTrack(startFrom - 5);
    } else {
      lvl = startFrom;
      activeMode = lvl;
      trackIdx = 0; trackTimeLeft = 0; energy = 50; trackHits = 0; trackBreak = false;
      introQueue = buildLevelIntro(lvl);
      lvlPauseT = introQueue.reduce((sum, step) => sum + step.t, 0);
      BeatFX.startMusic(98, 120);
      updateHud();
    }
  }

  let lastHudKey = '';
  function fmtTime(sec) {
    const s = Math.max(0, Math.ceil(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function updateHud() {
    const isTrackMode = lvl > 5;
    const goal = getLvlGoal();
    const tStr = isTrackMode ? fmtTime(trackTimeLeft) : ('Ур.' + lvl);
    const pct = isTrackMode ? Math.max(0, Math.min(100, Math.round(energy))) : Math.round((hitsInLvl / goal) * 100);
    const key = `${tStr}_${score}_${combo}_${pct}`;
    if (key === lastHudKey) return;
    lastHudKey = key;

    const lvBox = document.getElementById('lv');
    if (lvBox && lvBox.parentElement) {
      lvBox.parentElement.innerHTML = isTrackMode
        ? `⏱ <span id="lv">${tStr}</span> · <span id="sc">${score}</span> · x<span id="cb">${combo}</span>`
        : `Ур.<span id="lv">${lvl}</span> · <span id="sc">${score}</span> · x<span id="cb">${combo}</span>`;
    }

    const fill = document.getElementById('bar-fill');
    fill.style.width = pct + '%';
    fill.classList.toggle('fever', isTrackMode && energy <= 25);
    document.getElementById('bar-txt').textContent = isTrackMode
      ? ('ЭНЕРГИЯ ' + pct + '%')
      : ('ОБУЧ. ' + lvl + '/5 · ' + hitsInLvl + '/' + goal);
  }

  function applyPenalty(ptsLoss, energyLoss, label, col = '#ef4444') {
    combo = 1;
    score = Math.max(0, score - ptsLoss);
    adapt(false, false);
    if (lvl <= 5) {
      hitsInLvl = Math.max(0, hitsInLvl - 2); // штраф x2 на шкалу обучения
    } else {
      energy = Math.max(0, energy - energyLoss);
      if (energy <= 0) {
        showMsg('ЭНЕРГИЯ НА НУЛЕ!', '#ef4444');
        updateHud();
        setTimeout(() => finishRun(), 250);
        return true;
      }
    }
    showMsg(label, col);
    updateHud();
    return false;
  }

  function tap(swipeDir = null) {
    if (!playing || trackBreak || lvlPauseT > 0 || !rings.length) return;
    const targetR = Math.max(34, Math.min(W, H) * 0.105);

    const baseWin = getHitWin();
    let best = null, minD = 9999;
    rings.forEach(r => {
      const d = Math.abs(r.r - targetR);
      if (d < minD) { minD = d; best = r; }
    });

    if (best && minD <= baseWin) {
      if (best.trap) {
        if (best.hintTag === 'trap') tutState.seenTrap = false;
        rings.splice(rings.indexOf(best), 1);
        BeatFX.beep(120, 0.26, 'sawtooth');
        aimAlert = { text: 'ЛОВУШКА!', col: '#ef4444', t: 1.1 };
        applyPenalty(50, 18, 'ЛОВУШКА! -50 ОЧ.', '#ef4444');
        return;
      }

      if (isRingZapping(best)) {
        rings.splice(rings.indexOf(best), 1);
        shockT = 1.6;
        BeatFX.spawnCrumble(cx, cy, targetR, '#fde047');
        BeatFX.shockSound();
        aimAlert = { text: 'УДАР ТОКОМ!', col: '#fde047', t: 1.1 };
        applyPenalty(50, 20, 'УДАР ТОКОМ! -50 ОЧ.', '#fde047');
        return;
      }

      if (best.swipeDir) {
        if (!swipeDir || swipeDir !== best.swipeDir) {
          BeatFX.spawnCrumble(cx, cy, Math.max(20, best.r), best.col);
          rings.splice(rings.indexOf(best), 1);
          aimAlert = { text: !swipeDir ? 'НУЖЕН СВАЙП!' : 'НЕ В ТУ СТОРОНУ!', col: '#ef4444', t: 0.95 };
          applyPenalty(20, 14, !swipeDir ? 'НУЖЕН СВАЙП! -20' : 'НЕ ТУДА! -20', '#ef4444');
          return;
        }
      }

      const acc = Math.max(0, 1 - minD / baseWin);
      const perf = acc >= 0.72;

      if (lvl > 5 && best.swipeDir && tutState.swipeHits < 3) {
        tutState.swipeHits++;
        BeatFX.spawnTextBurst(cx, cy - targetR - 36, best.col);
      }

      if ((lvl === 1 && tutState.lvl1Hits < 3) || best.hintTag || (lvl === 5 && best.hasZap && tutState.zapHits < 3)) {
        if (lvl === 1 && tutState.lvl1Hits < 3) tutState.lvl1Hits++;
        if (lvl === 5 && best.hasZap && tutState.zapHits < 3) tutState.zapHits++;
        BeatFX.spawnTextBurst(cx, cy - targetR - 36, '#fde047');
      }

      if (best.hits > 1) {
        best.hits--; best.r += 18;
        BeatFX.spawnHit(cx, cy, targetR, '#f59e0b', false);
        showMsg('ЕЩЁ РАЗ! (x2)', '#f59e0b');
        return;
      }

      const pts = Math.round((10 + Math.round(acc * 22)) * combo);
      score += pts; combo = Math.min(8, combo + 1); adapt(true, perf);
      BeatFX.spawnHit(cx, cy, targetR, best.col, perf);
      rings.splice(rings.indexOf(best), 1);

      if (lvl <= 5) {
        hitsInLvl++;
        if (hitsInLvl >= getLvlGoal()) {
          triggerLevelTransition(lvl + 1);
          return;
        }
      } else {
        trackHits++;
        energy = Math.min(100, energy + (perf ? 4.5 : 3.0));
        if (trackHits % 25 === 0) activeMode = 1 + Math.floor(Math.random() * 5);
      }

      showMsg((perf ? 'ИДЕАЛЬНО! +' : 'ТОЧНО +') + pts, best.col);
      updateHud();
    } else {
      if (best) {
        if (best.hintTag === 'dbl') tutState.seenDbl = false;
        if (best.hintTag === 'fast') tutState.seenFast = false;
        BeatFX.spawnCrumble(cx, cy, Math.max(20, best.r), best.col);
        rings.splice(rings.indexOf(best), 1);
      }
      applyPenalty(20, 14, 'МИМО! -20 ОЧ.', '#ef4444');
    }
  }

  function drawAim(targetR, win, zappingNow) {
    let near = null, minD = 9999;
    rings.forEach(r => {
      if (r.trap) return;
      const d = r.r - targetR;
      if (d > -win && d < minD) { minD = d; near = r; }
    });
    const maxDist = Math.max(W, H) * 0.4;
    const prox = near ? Math.max(0, Math.min(1, 1 - Math.abs(minD) / maxDist)) : 0;
    const haloCol = zappingNow ? '#fde047' : (near ? near.col : '#38bdf8');

    ctx.save();
    if (prox > 0.03 || zappingNow) {
      const p = zappingNow ? 0.9 : prox;
      const hRad = targetR + 12 + p * 54;
      const inRad = Math.max(1, targetR - 18 * p);
      const g = ctx.createRadialGradient(cx, cy, inRad, cx, cy, hRad);
      g.addColorStop(0, hexRgba(haloCol, 0));
      g.addColorStop(0.32, hexRgba('#ffffff', 0.25 * p));
      g.addColorStop(0.62, hexRgba(haloCol, 0.48 * p));
      g.addColorStop(1, hexRgba(haloCol, 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, hRad, 0, 6.28); ctx.fill();
    }
    ctx.strokeStyle = zappingNow ? '#fde047' : '#ffffff';
    ctx.lineWidth = 3.5 + prox * 4.5;
    ctx.beginPath(); ctx.arc(cx, cy, targetR, 0, 6.28); ctx.stroke();
    ctx.restore();

    const f = rings.at(0);
    if (playing && f && f.swipeDir && f.r <= targetR + win * 2.4 && f.r >= targetR - win) {
      const fade = Math.min(1, (targetR + win * 2.4 - f.r) / (win * 0.55));
      BeatFX.drawSwipeArrow(ctx, cx, cy, targetR, f.swipeDir, f.col, fade);
    }
  }

  function getActiveTutorialHint(targetR, win) {
    if (aimAlert.t > 0) {
      return { text: aimAlert.text, col: aimAlert.col, sway: true };
    }
    if (lvlPauseT > 0 || lvl > 5 || !rings.length) return null;
    const f = rings.at(0);
    if (f.r < targetR - win) return null;

    if (lvl > 5 && tutState.swipeHits < 3) {
      const showArrow = f.swipeDir && f.r <= targetR + win * 2.4;
      return showArrow ? { text: 'СВАЙПАЙ ПО СТРЕЛКЕ!', col: '#10b981', sway: false } : null;
    }
    const inZone = Math.abs(f.r - targetR) <= win;

    if (lvl === 1 && tutState.lvl1Hits < 3) {
      return inZone ? { text: 'ТАПАЙ!', col: '#10b981', sway: false } : null;
    }
    if (f.hintTag === 'dbl') {
      return inZone ? { text: 'ТАПАЙ 2 РАЗА!', col: '#10b981', sway: false } : null;
    }
    if (f.hintTag === 'fast') {
      return inZone ? { text: 'ТАПАЙ!', col: '#10b981', sway: false } : null;
    }
    if (f.hintTag === 'trap') {
      // Горит только пока ловушка идёт по внешнему ореолу до белой грани прицела (f.r > targetR)
      return (f.r <= targetR + win && f.r > targetR)
        ? { text: 'НЕ ТАПАЙ!', col: '#ef4444', sway: false }
        : null;
    }
    if (lvl === 5 && tutState.zapHits < 3 && f.hasZap) {
      return isRingZapping(f)
        ? { text: 'ОСТОРОЖНО ТОК!', col: '#fde047', sway: true }
        : { text: 'ТОК СНЯТ — ТАПАЙ!', col: '#10b981', sway: false };
    }
    return null;
  }

  function renderLevelGrid() {
    const grid = document.getElementById('lvl-grid');
    if (!grid) return;
    const maxUnlocked = Math.max(1, save.bestLvl || 1);
    if (selectedLvl > maxUnlocked) selectedLvl = maxUnlocked;
    const endLvl = Math.max(6, maxUnlocked);
    const startLvl = Math.max(1, endLvl - 5);

    let html = '';
    for (let i = startLvl; i <= endLvl; i++) {
      const locked = i > maxUnlocked;
      const active = i === selectedLvl;
      const label = i <= 5 ? `Обуч. ${i}` : `Трек ${i - 5}`;
      html += `<button type="button" class="lvl-btn${active ? ' active' : ''}" data-lvl="${i}" ${locked ? 'disabled style="opacity:0.4;cursor:not-allowed;"' : ''}>${locked ? '🔒 ' : ''}${label}</button>`;
    }
    grid.innerHTML = html;
    grid.querySelectorAll('.lvl-btn:not([disabled])').forEach(btn => {
      btn.onclick = () => {
        selectedLvl = parseInt(btn.dataset.lvl, 10) || 1;
        renderLevelGrid();
      };
    });
  }

  function renderChartAndLb() {
    const bLvl = Math.max(1, save.bestLvl || 1);
    document.getElementById('best-val').textContent = (bLvl <= 5 ? 'Обуч. ' + bLvl + '/5' : 'Трек ' + (bLvl - 5)) + ' · ' + save.best + ' оч.';
    renderLevelGrid();

    const map = new Map();
    onlineTop.forEach(p => {
      if ((p.xp || 0) > 0) map.set(p.id, { name: p.name, xp: p.xp, lvl: p.surv || 1, me: p.id === save.uid });
    });
    const prev = map.get(save.uid);
    const myBest = Math.max(save.best || 0, prev?.xp || 0);
    if (myBest > 0 && save.name) {
      map.set(save.uid, {
        name: save.name,
        xp: myBest,
        lvl: Math.max(bLvl, prev?.lvl || 1),
        me: true
      });
    }
    const rows = Array.from(map.values()).sort((a, b) => b.xp - a.xp).slice(0, 15);
    document.getElementById('lb-list').innerHTML = rows.length
      ? rows.map((r, i) => `<div class="lb-row${r.me ? ' me' : ''}"><span>#${i + 1} ${r.name}</span><b>Ур.${r.lvl} · ${r.xp} оч.</b></div>`).join('')
      : '<div class="lb-row" style="justify-content:center;color:#64748b;">Пока нет рекордов — станьте первым!</div>';
  }

  async function syncLb(newScore = 0) {
    const canWrite = newScore > 0 && Boolean(save.name && save.name.trim());
    try {
      const payload = canWrite
        ? {
            gameId: 'neonbeat', userId: save.uid, name: save.name.trim(),
            score: newScore, totalXp: save.best, bestSurvSec: save.bestLvl || 1,
            lastResetEpoch: save.lastResetEpoch || 0
          }
        : {
            gameId: 'neonbeat', userId: save.uid,
            score: 0, totalXp: 0,
            lastResetEpoch: save.lastResetEpoch || 0
          };
      const resp = await fetch(LB_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const d = await resp.json();
      if (d.ok) {
        const ep = Math.max(d.resetEpoch || 0, d.personalReset || 0);
        if (ep > (save.lastResetEpoch || 0)) {
          localStorage.setItem('nb_save', JSON.stringify({ lastResetEpoch: ep }));
          location.reload(); return;
        }
        if (Array.isArray(d.top)) onlineTop = d.top;
        renderChartAndLb();
      }
    } catch (e) {}
  }

  function openTrackBreak() {
    trackBreak = true;
    rings.forEach(r => BeatFX.spawnHit(cx, cy, Math.max(24, r.r), r.col, true));
    rings = [];
    const bonus = Math.round(energy * 5);
    score += bonus;
    BeatFX.stopMusic();
    BeatFX.beep(523.3, 0.16);
    setTimeout(() => BeatFX.beep(659.2, 0.22), 110);
    updateHud();

    document.getElementById('brk-title').textContent = 'Трек ' + trackIdx + ' пройден!';
    document.getElementById('brk-info').textContent = 'Остаток энергии ' + Math.round(energy) + '% · Бонус: +' + bonus + ' оч.';
    document.getElementById('brk-score').textContent = score + ' оч.';
    document.getElementById('btn-next-track').textContent = '▶ Продолжить (Трек ' + (trackIdx + 1) + ')';
    document.getElementById('break-modal').classList.remove('hidden');
  }

  function finishRun() {
    playing = false;
    trackBreak = false;
    BeatFX.stopMusic();
    document.getElementById('break-modal')?.classList.add('hidden');
    const reachedLvl = trackIdx > 0 ? (5 + trackIdx) : lvl;
    if (reachedLvl > (save.bestLvl || 1)) {
      save.bestLvl = reachedLvl;
      selectedLvl = reachedLvl;
      saveState();
    }
    if (score > 0) {
      if (score > save.best) save.best = score;
      saveState();
      syncLb(score);
    }
    const resLabel = trackIdx > 0 ? ('Трек ' + trackIdx) : ('Обуч. ' + lvl + '/5');
    document.getElementById('m-title').textContent = resLabel + ' · ' + score + ' оч.';
    document.getElementById('btn-play').textContent = 'Играть снова';
    document.getElementById('modal').classList.remove('hidden');
    renderChartAndLb();
  }

  let touchStartY = 0;
  document.addEventListener('touchstart', e => {
    touchStartY = e.touches.item(0)?.clientY || 0;
    lockSheet();
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    const card = e.target.closest('.card');
    if (!card) { e.preventDefault(); return; }
    const dy = (e.touches.item(0)?.clientY || 0) - touchStartY;
    const atTop = card.scrollTop <= 0 && dy > 0;
    const atBottom = card.scrollTop + card.clientHeight >= card.scrollHeight - 1 && dy < 0;
    if (atTop || atBottom) e.preventDefault();
  }, { passive: false });
  cvs.addEventListener('touchstart', e => { e.preventDefault(); lockSheet(); }, { passive: false });
  cvs.addEventListener('pointerdown', e => {
    e.preventDefault();
    lockSheet();
    if (cvs.setPointerCapture) { try { cvs.setPointerCapture(e.pointerId); } catch (err) {} }
    ptrDown = { x: e.clientX, y: e.clientY, swiped: false };
  });
  cvs.addEventListener('pointermove', e => {
    if (!playing || trackBreak || lvlPauseT > 0) return;
    // 1. Свайп с зажатой кнопкой мыши или пальцем
    if (ptrDown && !ptrDown.swiped) {
      const dx = e.clientX - ptrDown.x;
      const dy = e.clientY - ptrDown.y;
      if (Math.hypot(dx, dy) >= 22) {
        ptrDown.swiped = true;
        const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
        tap(dir);
      }
      return;
    }
    // 2. На ПК: если активна стрелка в зоне прицела, срабатывает также взмах курсором мыши без зажатия
    const frontRing = rings.find(r => !r.trap);
    if (e.pointerType === 'mouse' && frontRing && frontRing.swipeDir) {
      const targetR = Math.max(34, Math.min(W, H) * 0.105);
      if (Math.abs(frontRing.r - targetR) <= getHitWin()) {
        if (!hoverSwipe) { hoverSwipe = { x: e.clientX, y: e.clientY }; return; }
        const dx = e.clientX - hoverSwipe.x;
        const dy = e.clientY - hoverSwipe.y;
        if (Math.hypot(dx, dy) >= 28) {
          hoverSwipe = null;
          const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          tap(dir);
        }
      } else {
        hoverSwipe = null;
      }
    }
  });
  cvs.addEventListener('pointerup', e => {
    if (cvs.releasePointerCapture) { try { cvs.releasePointerCapture(e.pointerId); } catch (err) {} }
    if (!ptrDown) return;
    const wasSwiped = ptrDown.swiped;
    ptrDown = null;
    if (!wasSwiped) tap(null);
  });
  document.getElementById('btn-play').onclick = start;
  document.getElementById('btn-back').onclick = finishRun;
  document.getElementById('btn-next-track').onclick = () => startNewTrack(trackIdx + 1);
  document.getElementById('btn-break-finish').onclick = finishRun;
  document.getElementById('btn-portal').onclick = () => { location.href = '../index.html'; };

  document.getElementById('btn-share').onclick = () => {
    const val = Math.max(score, save.best);
    const site = ['https:/', 'games.wolf-studio.ru'].join('/');
    const isMax = Boolean(wa?.initData);
    const param = 'max_neonbeat' + (val > 0 ? '_beat_' + val : '');
    const link = isMax ? (site + '/?to=' + param) : (site + '/');
    const text = 'Мой рекорд в Neon Beat — ' + val + ' оч.! Попробуй побить:';
    if (wa?.shareMaxContent) wa.shareMaxContent({ text, link });
    else if (navigator.share) navigator.share({ title: 'Neon Beat', text, url: link }).catch(() => {});
    else {
      navigator.clipboard?.writeText(text + ' ' + link);
      alert('Ссылка-вызов скопирована в буфер обмена!');
    }
  };

  const fbModal = document.getElementById('fb-modal');
  document.getElementById('btn-open-fb').onclick = () => fbModal.classList.remove('hidden');
  document.getElementById('fb-close').onclick = () => fbModal.classList.add('hidden');
  document.getElementById('fb-send').onclick = async () => {
    const text = document.getElementById('fb-text').value.trim();
    if (!text) return;
    const uMax = window.WebApp?.initDataUnsafe?.user || {};
    const contact = document.getElementById('fb-contact').value.trim() || (uMax.username ? '@' + uMax.username : '');
    const btn = document.getElementById('fb-send');
    btn.disabled = true; btn.textContent = 'Отправка...';
    try {
      await fetch(LB_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'feedback', gameId: 'neonbeat', userId: save.uid, name: save.name, contact, text })
      });
      document.getElementById('fb-text').value = '';
      fbModal.classList.add('hidden');
      alert('Спасибо! Сообщение отправлено разработчику.');
    } catch (e) { alert('Не удалось отправить. Попробуйте позже.'); }
    finally { btn.disabled = false; btn.textContent = 'Отправить'; }
  };

  const nameInp = document.getElementById('in-name');
  if (nameInp) {
    nameInp.value = save.name;
    nameInp.oninput = () => {
      if (nameInp.value.trim()) nameInp.style.borderColor = '';
    };
    nameInp.onchange = () => {
      const v = nameInp.value.trim().slice(0, 14);
      save.name = v;
      if (v) localStorage.setItem('nb_name_custom', '1');
      saveState();
      renderChartAndLb();
    };
  }
  renderChartAndLb();
  syncLb(0);
  let mxPoll = 0;
  const mxTmr = setInterval(() => {
    if (applyMaxUser()) { renderChartAndLb(); syncLb(0); clearInterval(mxTmr); }
    else if (++mxPoll >= 16) clearInterval(mxTmr);
  }, 250);

  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) { tLast = now; return; }
    const dt = Math.min(0.05, (now - tLast) / 1000 || 0.016); tLast = now;
    const targetR = Math.max(34, Math.min(W, H) * 0.105);

    ctx.save();
    if (shockT > 0) {
      shockT = Math.max(0, shockT - dt);
      const amp = shockT * 14;
      ctx.translate((Math.random() - 0.5) * amp, (Math.random() - 0.5) * amp);
    }

    if (playing) {
      if (lvlPauseT > 0) lvlPauseT = Math.max(0, lvlPauseT - dt);
      const lvlSpeedMult = getRingSpeed(1) / (112 * skill);
      const moveSpd = (34 + Math.min(75, (lvl - 1) * 6)) * lvlSpeedMult * skill;
      const dx = tx - cx, dy = ty - cy, dist = Math.hypot(dx, dy);
      if (dist < 12) pickTargetPos();
      else { cx += (dx / dist) * moveSpd * dt; cy += (dy / dist) * moveSpd * dt; }
    }

    BeatFX.drawBg(ctx, W, H, cx, cy, dt, playing ? skill : 1.15);

    // Красивые неоновые круги на фоне в меню и во время перерыва между треками
    if (!playing || trackBreak) {
      spawnCd -= dt;
      if (spawnCd <= 0) {
        spawnCd = 0.35 + Math.random() * 0.55;
        const bc = cols[Math.floor(Math.random() * cols.length)];
        BeatFX.waves.push({
          x: W * (0.12 + Math.random() * 0.76),
          y: H * (0.12 + Math.random() * 0.76),
          r: 10 + Math.random() * 24,
          col: bc,
          a: 0.85,
          lw: 2.5 + Math.random() * 2.5
        });
      }
    }

    const win = getHitWin();
    if (!trackBreak) drawAim(targetR, win, false);

    if (playing && !trackBreak && lvlPauseT <= 0) {
      if (lvl > 5) {
        trackTimeLeft -= dt;
        updateHud();
        if (trackTimeLeft <= 0) {
          openTrackBreak();
          ctx.restore();
          return;
        }
      }

      spawnCd -= dt;
      if (spawnCd <= 0) {
        spawnRing();
        const bpm = BeatFX.track?.bpm || 104;
        const beatSec = 60 / bpm; // длина 1 удара музыки в секундах
        const lastR = rings.at(-1);
        const mult = lastR?.swipeDir ? 1.5 : (lastR?.hits > 1 ? 1.65 : 1.0);
        const beatsStep = (lastR?.swipeDir || lastR?.hits > 1 ? 2 : (Math.random() < 0.35 ? 1 : 2)) * mult;
        spawnCd = Math.max(0.55, beatSec * beatsStep);
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.r -= r.spd * dt;
        const rad = Math.max(1, r.r);
        drawRingHalo(r, rad, win);
        if (isRingZapping(r)) BeatFX.drawRingLightning(ctx, cx, cy, rad);

        if (r.r < targetR - win) {
          rings.splice(i, 1);
          if (r.trap) {
            BeatFX.spawnCrumble(cx, cy, rad, '#ef4444');
            score += 15;
            showMsg('ЛОВУШКА ОБОЙДЕНА! +15', '#10b981');
            updateHud();
            continue;
          }
          if (r.hintTag === 'dbl') tutState.seenDbl = false;
          if (r.hintTag === 'fast') tutState.seenFast = false;
          if (r.hintTag === 'zap') tutState.seenZap = false;
          BeatFX.spawnCrumble(cx, cy, rad, r.col);
          if (applyPenalty(20, 14, 'ПРОПУСК! -20 ОЧ.', '#ef4444')) break;
        }
      }
    }

    BeatFX.drawParticles(ctx, dt);

    if (aimAlert.t > 0) aimAlert.t = Math.max(0, aimAlert.t - dt);
    if (playing) {
      const hint = getActiveTutorialHint(targetR, win);
      if (hint) BeatFX.drawAimHint(ctx, cx, cy, targetR, hint.text, hint.col, hint.sway);
    }

    if (introQueue.length > 0) {
      const step = introQueue.at(0);
      step.t -= dt;
      if (step.t <= 0) {
        if (step.burst) BeatFX.spawnTextBurst(W / 2, H * 0.44, step.col);
        introQueue.shift();
      } else {
        BeatFX.drawLevelBanner(ctx, W, H, step);
      }
    }

    if (msgT > 0) msgT -= dt;
    BeatFX.drawStaticText(ctx, W, H, msgT > 0 ? msg : '', msgCol);
    ctx.restore();
  }
  requestAnimationFrame(loop);
})();
