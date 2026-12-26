(() => {
  const cvs = document.getElementById('c'), ctx = cvs.getContext('2d');
  const LB_URL = ['https:/', 'functions.yandexcloud.net', 'd4e8ct9do3ofenu2cg1p'].join('/');
  const BOT = 'se1000009182_1_bot';
  const cols = ['#38bdf8', '#f59e0b', '#ec4899', '#10b981', '#a855f7'];
  const SHAPES = ['triangle', 'circle', 'diamond', 'hex', 'rect', 'square'];

  let W = 0, H = 0, playing = false, score = 0, combo = 1, rings = [], lvl = 1, hitsInLvl = 0, feverT = 0;
  let tLast = 0, spawnCd = 0, msg = '', msgCol = '#38bdf8', msgT = 0, hintT = 0, skill = 1.0, streak = 0;
  let cx = 0, cy = 0, tx = 0, ty = 0, pulseT = 0, aimShape = 0, shapeTimer = 0, shapeLocked = false;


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
    name: 'Игрок_' + Math.floor(100 + Math.random() * 899),
    best: 0, bestLvl: 1, lastResetEpoch: 0
  }, JSON.parse(localStorage.getItem('nb_save') || 'null') || {});
  const saveState = () => localStorage.setItem('nb_save', JSON.stringify(save));

  function applyMaxUser() {
    const u = window.WebApp?.initDataUnsafe?.user || window.parent?.WebApp?.initDataUnsafe?.user;
    if (!u) return false;
    let upd = false;
    if (u.id && save.uid !== 'max_' + u.id) { save.uid = 'max_' + u.id; upd = true; }
    const raw = u.username ? ('@' + String(u.username).replace(/^@/, '')) : (u.first_name || '');
    const mName = raw.trim().slice(0, 14);
    if (mName && !localStorage.getItem('nb_name_custom') && save.name !== mName) {
      save.name = mName; upd = true;
    }
    if (upd) {
      saveState();
      const inp = document.getElementById('in-name');
      if (inp) inp.value = save.name;
    }
    return upd;
  }
  applyMaxUser();
  saveState();
  let onlineTop = [];

  function getPlayBounds() {
    const mob = W <= 768;
    const minX = mob ? W * 0.15 : W * 0.24;
    const maxX = W - minX;
    // Смартфон: 25%..60% от низа (40%..75% сверху); ПК: 35%..72% сверху
    const minY = mob ? H * 0.40 : H * 0.35;
    const maxY = mob ? H * 0.75 : H * 0.72;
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
      skill = Math.min(1.28, skill + (perf ? 0.012 : 0.006));
    } else {
      streak = Math.min(-1, streak - 1);
      const drop = streak <= -2 ? 0.09 : 0.05;
      skill = Math.max(0.72, skill - drop);
    }
  }

  function showMsg(txt, col = '#38bdf8') { msg = txt; msgCol = col; msgT = 0.65; }

  const isShapeMode = () => lvl >= 7 && lvl <= 10;

  function traceShape(sh, x, y, r) {
    ctx.beginPath();
    if (sh === 'circle') { ctx.arc(x, y, r, 0, 6.28); return; }
    if (sh === 'square') { const s = r * 0.85; ctx.rect(x - s, y - s, s * 2, s * 2); return; }
    if (sh === 'rect') { ctx.rect(x - r * 1.15, y - r * 0.62, r * 2.3, r * 1.24); return; }
    if (sh === 'diamond') {
      ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r * 0.9, y);
      ctx.lineTo(x, y + r * 1.15); ctx.lineTo(x - r * 0.9, y); ctx.closePath(); return;
    }
    const sides = sh === 'triangle' ? 3 : 6;
    const rot = sh === 'triangle' ? -Math.PI / 2 : 0;
    for (let i = 0; i < sides; i++) {
      const a = rot + (i / sides) * 6.28;
      i ? ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r) : ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
  }

  function spawnRing() {
    const startR = Math.max(W, H) * 0.46;
    const targetR = Math.max(34, Math.min(W, H) * 0.105);
    if (isShapeMode()) {
      // Скорость на 7 ур. падает до начальной и растёт на 3%/ур., но не быстрее 2 кругов перебора (12с)
      const mult = Math.pow(1.03, lvl - 7);
      const maxSpdFor2Cycles = (startR - targetR) / (12.0 / mult);
      const spd = Math.min(65 * mult, maxSpdFor2Cycles);
      shapeLocked = false;
      rings.push({
        r: startR, spd, col: cols[Math.floor(Math.random() * cols.length)],
        hits: 1, shape: SHAPES[Math.floor(Math.random() * SHAPES.length)]
      });
      return;
    }
    const effLvl = lvl >= 11 ? (1 + (lvl - 11) * 0.5) : lvl;
    const lvlSpd = 65 * Math.pow(1.03, effLvl - 1);
    const baseSpd = lvlSpd * (lvl >= 11 ? 0.92 : skill) * (feverT > 0 ? 1.08 : 1);
    const dblChance = Math.min(0.4, Math.max(0, (effLvl - 1) * 0.04));
    const roll = Math.random();
    if (feverT <= 0 && lvl >= 3 && lvl < 11 && roll < 0.12) {
      rings.push({ r: startR, spd: baseSpd * 0.94, col: '#ef4444', hits: 1, trap: true });
    } else if (roll < 0.12 + dblChance) {
      rings.push({ r: startR, spd: baseSpd * 0.88, col: '#f59e0b', hits: 2 });
    } else if (lvl >= 2 && roll < 0.28 + dblChance) {
      rings.push({ r: startR, spd: baseSpd * 1.15, col: '#ec4899', hits: 1, fast: true });
    } else {
      rings.push({ r: startR, spd: baseSpd, col: cols[Math.floor(Math.random() * cols.length)], hits: 1 });
    }
  }

  function getHitWin() {
    if (isShapeMode()) return Math.max(54, Math.round(115 * Math.pow(0.96, lvl - 7)));
    const effLvl = lvl >= 11 ? (1 + (lvl - 11) * 0.5) : lvl;
    const base = 132 * Math.pow(0.95, effLvl - 1);
    return Math.max(46, Math.round(base / Math.sqrt(lvl >= 11 ? 0.9 : skill)));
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

    const sh = r.shape || 'circle';
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5;
    if (r.fast) ctx.setLineDash([14, 10]);
    traceShape(sh, cx, cy, rad); ctx.stroke();

    ctx.strokeStyle = r.col; ctx.lineWidth = r.hits > 1 ? 6 : 4.5;
    traceShape(sh, cx, cy, rad); ctx.stroke();
    if (r.hits > 1) { traceShape(sh, cx, cy, rad + 11); ctx.stroke(); }
    if (r.trap) { ctx.setLineDash([5, 6]); traceShape(sh, cx, cy, Math.max(1, rad - 8)); ctx.stroke(); }
    ctx.restore();
  }

  function start() {
    lockSheet();
    score = 0; combo = 1; lvl = 1; hitsInLvl = 0; feverT = 0; rings = [];
    BeatFX.fx = []; BeatFX.waves = []; spawnCd = 0.35; skill = 1.0; streak = 0; msgT = 0; hintT = 4.5;
    pulseT = 0; aimShape = 0; shapeTimer = 0; shapeLocked = false;
    const b = getPlayBounds();
    cx = W / 2; cy = (b.minY + b.maxY) / 2; pickTargetPos(); playing = true;
    document.getElementById('modal').classList.add('hidden');
    updateHud(); BeatFX.beep(440, 0.1);
  }

  function updateHud() {
    document.getElementById('lv').textContent = lvl;
    document.getElementById('sc').textContent = score;
    document.getElementById('cb').textContent = combo;
    const goal = isShapeMode() ? 6 : 12;
    const pct = feverT > 0 ? Math.round((feverT / 6) * 100) : Math.round((hitsInLvl / goal) * 100);
    const fill = document.getElementById('bar-fill');
    fill.style.width = pct + '%';
    fill.classList.toggle('fever', feverT > 0);
    document.getElementById('bar-txt').textContent = feverT > 0 ? '🔥 FEVER x2' : ('УР.' + lvl + ' · ' + hitsInLvl + '/' + goal);
  }

  function tap() {
    if (!playing || !rings.length) return;
    const targetR = Math.max(34, Math.min(W, H) * 0.105);
    const curSh = isShapeMode() ? SHAPES[aimShape] : 'circle';

    if (isShapeMode()) {
      const f = rings[0];
      if (!shapeLocked) {
        if (curSh === f.shape) {
          shapeLocked = true;
          f.spd = Math.max(f.spd, 65 * Math.pow(1.03, 3));
          BeatFX.playNote();
          BeatFX.spawnHit(cx, cy, targetR, f.col, false);
          showMsg('ФОРМА ПОЙМАНА! ЖДИ ОРЕОЛ', f.col);
        } else {
          showMsg('НЕ ТА ФОРМА!', '#ef4444'); BeatFX.beep(150, 0.15);
        }
        return;
      }
    }

    let best = null, minD = 9999;
    rings.forEach(r => { const d = Math.abs(r.r - targetR); if (d < minD) { minD = d; best = r; } });
    const win = getHitWin();

    if (best && minD <= win) {
      if (best.trap) {
        rings.splice(rings.indexOf(best), 1);
        combo = 1; hitsInLvl = Math.max(0, hitsInLvl - 2); adapt(false, false);
        showMsg('ЛОВУШКА! НЕ ТАПАЙ!', '#ef4444'); BeatFX.beep(120, 0.25); updateHud();
        return;
      }
      const acc = Math.max(0, 1 - minD / win);
      const perf = acc >= 0.72;
      BeatFX.playNote();
      if (best.hits > 1) {
        best.hits--; best.r += 18;
        BeatFX.spawnHit(cx, cy, targetR, '#f59e0b', false);
        showMsg('ЕЩЁ РАЗ! (x2)', '#f59e0b');
        return;
      }
      const mult = feverT > 0 ? 2 : 1;
      const pts = Math.round((10 + Math.round(acc * 22)) * combo * mult * (isShapeMode() ? 1.5 : 1));
      score += pts; combo = Math.min(8, combo + 1); adapt(true, perf);
      const goal = isShapeMode() ? 6 : 12;
      if (feverT <= 0) {
        hitsInLvl++;
        if (hitsInLvl >= goal) {
          hitsInLvl = 0; feverT = isShapeMode() ? 0 : 6.0; lvl++;
          const note = lvl === 7 ? ' · НОВЫЙ РЕЖИМ ФОРМ!' : (lvl === 11 ? ' · СПОКОЙНЫЙ ПОТОК!' : '');
          showMsg('УРОВЕНЬ ' + lvl + note, '#f59e0b');
        } else showMsg((perf ? 'ИДЕАЛЬНО! +' : 'ТОЧНО +') + pts, best.col);
      } else showMsg('FEVER +' + pts, '#f59e0b');
      BeatFX.spawnHit(cx, cy, targetR, best.col, perf);
      rings.splice(rings.indexOf(best), 1);
      shapeLocked = false;
      updateHud();
    } else {
      if (best) {
        BeatFX.spawnCrumble(cx, cy, Math.max(20, best.r), best.col);
        rings.splice(rings.indexOf(best), 1);
        shapeLocked = false;
      }
      combo = 1; hitsInLvl = Math.max(0, hitsInLvl - 1); adapt(false, false);
      showMsg('МИМО!', '#ef4444'); BeatFX.beep(150, 0.18); updateHud();
    }
  }

  function drawAim(targetR, win) {
    let near = null, minD = 9999;
    rings.forEach(r => {
      if (r.trap) return;
      const d = r.r - targetR;
      if (d > -win && d < minD) { minD = d; near = r; }
    });
    const maxDist = Math.max(W, H) * 0.4;
    const prox = near ? Math.max(0, Math.min(1, 1 - Math.abs(minD) / maxDist)) : 0;
    const haloCol = near ? near.col : '#38bdf8';
    const curSh = isShapeMode() ? SHAPES[aimShape] : 'circle';

    ctx.save();
    if (prox > 0.03) {
      const hRad = targetR + 12 + prox * 54;
      const inRad = Math.max(1, targetR - 18 * prox);
      const g = ctx.createRadialGradient(cx, cy, inRad, cx, cy, hRad);
      g.addColorStop(0, hexRgba(haloCol, 0));
      g.addColorStop(0.32, hexRgba('#ffffff', 0.25 * prox));
      g.addColorStop(0.62, hexRgba(haloCol, 0.45 * prox));
      g.addColorStop(1, hexRgba(haloCol, 0));
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(cx, cy, hRad, 0, 6.28); ctx.fill();
    }
    ctx.strokeStyle = shapeLocked ? '#10b981' : '#ffffff';
    ctx.lineWidth = 3.5 + prox * 4.5;
    traceShape(curSh, cx, cy, targetR); ctx.stroke();
    ctx.restore();
  }




  function renderChartAndLb() {
    const bLvl = Math.max(1, save.bestLvl || 1);
    document.getElementById('best-val').textContent = 'Ур. ' + bLvl + ' · ' + save.best + ' оч.';

    const map = new Map();
    onlineTop.forEach(p => map.set(p.id, { name: p.name, xp: p.xp, lvl: p.surv || 1, me: p.id === save.uid }));
    const prev = map.get(save.uid);
    map.set(save.uid, {
      name: save.name,
      xp: Math.max(save.best, prev?.xp || 0),
      lvl: Math.max(bLvl, prev?.lvl || 1),
      me: true
    });
    const rows = Array.from(map.values()).sort((a, b) => b.xp - a.xp).slice(0, 15);
    document.getElementById('lb-list').innerHTML = rows.map((r, i) =>
      `<div class="lb-row${r.me ? ' me' : ''}"><span>#${i + 1} ${r.name}</span><b>Ур.${r.lvl} · ${r.xp} оч.</b></div>`
    ).join('');
  }

  async function syncLb(newScore) {
    try {
      const resp = await fetch(LB_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gameId: 'neonbeat', userId: save.uid, name: save.name,
          score: newScore, totalXp: save.best, bestSurvSec: save.bestLvl || 1,
          lastResetEpoch: save.lastResetEpoch || 0
        })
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

  function finishRun() {
    playing = false;
    if (score > 0 || lvl > 1) {
      if (score > save.best) save.best = score;
      if (lvl > (save.bestLvl || 1)) save.bestLvl = lvl;
      saveState();
      syncLb(score);
    }
    document.getElementById('m-title').textContent = 'Итог забега';
    document.getElementById('m-desc').textContent = 'Уровень: ' + lvl + ' · Набрано: ' + score + ' оч.';
    document.getElementById('btn-play').textContent = 'Играть снова';
    document.getElementById('modal').classList.remove('hidden');
    renderChartAndLb();
  }


  let touchStartY = 0;
  document.addEventListener('touchstart', e => {
    touchStartY = e.touches[0]?.clientY || 0;
    lockSheet();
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
  cvs.addEventListener('touchstart', e => { e.preventDefault(); lockSheet(); }, { passive: false });
  cvs.addEventListener('pointerdown', e => { e.preventDefault(); lockSheet(); tap(); });
  document.getElementById('btn-play').onclick = start;
  document.getElementById('btn-back').onclick = finishRun;
  document.getElementById('btn-portal').onclick = () => { location.href = '../index.html'; };
  document.getElementById('btn-share').onclick = () => {
    const val = Math.max(score, save.best);
    const link = 'https://max.ru' + '/' + BOT + '?startapp=neonbeat_beat_' + val;
    const text = 'Мой рекорд в Neon Beat — ' + val + ' оч.! Попробуй побить:';
    if (wa?.shareMaxContent) wa.shareMaxContent({ text, link });
    else navigator.clipboard?.writeText(text + ' ' + link);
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
    nameInp.onchange = () => {
      const v = nameInp.value.trim().slice(0, 14);
      if (!v) { nameInp.value = save.name; return; }
      save.name = v;
      localStorage.setItem('nb_name_custom', '1');
      saveState();
      renderChartAndLb();
      syncLb(0);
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
    const dt = Math.min(0.05, (now - tLast) / 1000 || 0.016); tLast = now;
    const baseR = Math.max(34, Math.min(W, H) * 0.105);
    // На 5-м уровне прицел пульсирует: уменьшается на 30% и обратно с циклом 1.5с
    if (playing && lvl === 5) pulseT += dt;
    else pulseT = 0;
    const pulseMult = (lvl === 5) ? (0.85 + 0.15 * Math.cos((pulseT / 1.5) * 6.283)) : 1;
    const targetR = baseR * pulseMult;

    if (playing) {
      if (isShapeMode() && !shapeLocked) {
        shapeTimer += dt;
        if (shapeTimer >= 1.0) { shapeTimer -= 1.0; aimShape = (aimShape + 1) % SHAPES.length; }
      }
      const moveSpd = isShapeMode() ? 28 : ((34 + Math.min(80, (lvl - 1) * 8)) * (feverT > 0 ? 1.15 : 1));
      const dx = tx - cx, dy = ty - cy, dist = Math.hypot(dx, dy);
      if (dist < 12) pickTargetPos();
      else { cx += (dx / dist) * moveSpd * dt; cy += (dy / dist) * moveSpd * dt; }
      if (feverT > 0) { feverT = Math.max(0, feverT - dt); updateHud(); }
    }

    BeatFX.drawBg(ctx, W, H, cx, cy, dt, skill);

    const win = getHitWin();
    drawAim(targetR, win);

    if (playing) {
      spawnCd -= dt;
      if (isShapeMode()) {
        if (rings.length === 0 && spawnCd <= 0) { spawnRing(); spawnCd = 0.4; }
      } else if (spawnCd <= 0) {
        spawnRing();
        spawnCd = Math.max(0.7, (1.45 - (lvl - 1) * 0.04) / Math.sqrt(skill));
      }

      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i]; r.r -= r.spd * dt;
        const rad = Math.max(1, r.r);
        drawRingHalo(r, rad, win);

        if (r.r < targetR - win) {
          rings.splice(i, 1);
          shapeLocked = false;
          if (r.trap) { score += 10; updateHud(); continue; }
          BeatFX.spawnCrumble(cx, cy, rad, r.col);
          combo = 1; hitsInLvl = Math.max(0, hitsInLvl - 1); adapt(false, false);

          showMsg('ПРОПУСК!', '#ef4444'); BeatFX.beep(140, 0.18); updateHud();
        }
      }
    }

    BeatFX.drawParticles(ctx, dt);
    if (msgT > 0) msgT -= dt;
    if (hintT > 0) hintT -= dt;
    const hintTxt = hintT > 0 ? 'Тапай, когда ореол кольца совпадёт с белым прицелом' : '';
    BeatFX.drawStaticText(ctx, W, H, msgT > 0 ? msg : '', msgCol, hintTxt);
  }
  requestAnimationFrame(loop);
})();
