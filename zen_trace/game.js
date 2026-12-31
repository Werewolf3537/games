(() => {
  const bgC = document.getElementById('bg-c');
  const topC = document.getElementById('top-c');
  const fxC = document.getElementById('fx-c');
  const bgCtx = bgC.getContext('2d');
  const topCtx = topC.getContext('2d');
  const fxCtx = fxC.getContext('2d');

  const LB_URL = ['https:/', 'functions.yandexcloud.net', 'd4e8ct9do3ofenu2cg1p'].join('/');
  const MODES = [
    { id: 'snow', label: '❄️ Снег' },
    { id: 'sand', label: '🪨 Сад' },
    { id: 'frost', label: '🪟 Иней' }
  ];

  let W = 0, H = 0, dpr = 1;
  let playing = false;
  let mode = 'snow';
  let drawing = false;
  let lastX = null, lastY = null;
  let pct = 0;
  let roundCompleted = false;
  let tLast = 0;

  const wa = window.WebApp;
  function lockSheet() {
    if (wa) {
      wa.ready?.();
      wa.expand?.();
      wa.disableVerticalSwipes?.();
      wa.enableClosingConfirmation?.();
    }
    const trap = document.getElementById('ios-scroll-trap');
    if (trap && trap.scrollTop < 1) trap.scrollTop = 2;
  }
  lockSheet();

  let save = Object.assign({
    uid: 'zt_' + Math.random().toString(36).slice(2, 9),
    name: '',
    clears: 0
  }, JSON.parse(localStorage.getItem('zt_save') || 'null') || {});
  const saveState = () => localStorage.setItem('zt_save', JSON.stringify(save));

  function applyMaxUser() {
    const u = window.WebApp?.initDataUnsafe?.user || window.parent?.WebApp?.initDataUnsafe?.user;
    if (!u) return;
    if (u.id) save.uid = 'max_' + u.id;
    const raw = u.first_name ? (u.first_name + (u.last_name ? ' ' + u.last_name : '')) : (u.username || '');
    if (raw) save.name = raw.trim().slice(0, 14);
    saveState();
  }
  applyMaxUser();

  function updateStatsUI() {
    document.getElementById('best-val').textContent = save.clears || 0;
    const mObj = MODES.find(m => m.id === mode) || MODES[0];
    document.getElementById('mode-lbl').textContent = mObj.label;
  }

  function resize() {
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    [bgC, topC, fxC].forEach(c => {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
    });
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    topCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    resetSurface();
  }
  window.addEventListener('resize', resize);

  function resetSurface() {
    roundCompleted = false;
    pct = 0;
    ZenFX.particles = [];
    ZenFX.pings = [];
    ZenFX.renderSurface(bgCtx, topCtx, W, H, mode);
    document.getElementById('done-modal').classList.add('hidden');
    document.getElementById('btn-radar').classList.add('hidden');
    updateStatsUI();
    updateProgressUI(0);
  }

  function updateProgressUI(val) {
    pct = val;
    const str = val.toFixed(1) + '%';
    document.getElementById('pct-val').textContent = str;
    document.getElementById('bar-txt').textContent = 'ЧИСТОТА ' + str;
    const fill = document.getElementById('bar-fill');
    fill.style.width = Math.min(100, val) + '%';
    fill.classList.toggle('done', val >= 99);

    const radarBtn = document.getElementById('btn-radar');
    if (playing && val >= 94 && val < 99.6) radarBtn.classList.remove('hidden');
    else radarBtn.classList.add('hidden');

    if (playing && !roundCompleted && val >= 99.6) {
      roundCompleted = true;
      drawing = false;
      ZenFX.stopFrictionSound();
      ZenFX.playChime();
      save.clears = (save.clears || 0) + 1;
      saveState();
      updateStatsUI();

      // Мягко доочищаем оставшиеся 0.4% для визуального идеала
      topCtx.save();
      topCtx.globalCompositeOperation = 'destination-out';
      topCtx.fillStyle = '#000';
      topCtx.fillRect(0, 0, W, H);
      topCtx.restore();

      document.getElementById('pct-val').textContent = '100.0%';
      document.getElementById('bar-txt').textContent = 'ЧИСТОТА 100.0%';
      fill.style.width = '100%';
      radarBtn.classList.add('hidden');

      setTimeout(() => {
        document.getElementById('done-modal').classList.remove('hidden');
      }, 450);
    }
  }

  let calcTimer = null;
  function scheduleScan() {
    if (calcTimer) return;
    calcTimer = setTimeout(() => {
      calcTimer = null;
      scanSurface(false);
    }, 180);
  }

  function scanSurface(findSpots) {
    const cols = 42, rows = 42;
    const data = topCtx.getImageData(0, 0, topC.width, topC.height).data;
    const stepX = Math.max(1, Math.floor(topC.width / cols));
    const stepY = Math.max(1, Math.floor(topC.height / rows));

    let cleared = 0, total = 0;
    const dirtyPoints = [];

    for (let y = stepY >> 1; y < topC.height; y += stepY) {
      for (let x = stepX >> 1; x < topC.width; x += stepX) {
        const idx = (y * topC.width + x) * 4 + 3;
        if (data[idx] < 128) {
          cleared++;
        } else if (findSpots && dirtyPoints.length < 18) {
          dirtyPoints.push({ x: x / dpr, y: y / dpr });
        }
        total++;
      }
    }

    if (findSpots && dirtyPoints.length) {
      ZenFX.addPings(dirtyPoints);
    }
    const nextPct = total > 0 ? Math.min(100, (cleared / total) * 100) : 0;
    updateProgressUI(nextPct);
  }

  function drawStroke(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.4) return;
    const angle = Math.atan2(dy, dx);

    if (mode === 'snow') {
      topCtx.save();
      topCtx.globalCompositeOperation = 'source-over';
      topCtx.lineCap = 'round';
      topCtx.lineJoin = 'round';
      topCtx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      topCtx.lineWidth = 54;
      topCtx.beginPath(); topCtx.moveTo(x1, y1); topCtx.lineTo(x2, y2); topCtx.stroke();

      topCtx.strokeStyle = 'rgba(148, 163, 184, 0.42)';
      topCtx.lineWidth = 48;
      topCtx.beginPath(); topCtx.moveTo(x1, y1 + 2); topCtx.lineTo(x2, y2 + 2); topCtx.stroke();
      topCtx.restore();

      topCtx.save();
      topCtx.globalCompositeOperation = 'destination-out';
      topCtx.lineCap = 'round';
      topCtx.lineJoin = 'round';
      topCtx.lineWidth = 42;
      topCtx.beginPath(); topCtx.moveTo(x1, y1); topCtx.lineTo(x2, y2); topCtx.stroke();
      topCtx.restore();

      ZenFX.spawnParticles(x2, y2, 3, '#ffffff', 2.8);
    } else if (mode === 'sand') {
      const teeth = [-24, -12, 0, 12, 24];
      const perpX = -Math.sin(angle);
      const perpY = Math.cos(angle);

      teeth.forEach(off => {
        const ox = perpX * off;
        const oy = perpY * off;

        topCtx.save();
        topCtx.globalCompositeOperation = 'source-over';
        topCtx.lineCap = 'round';
        topCtx.strokeStyle = '#f5efe0';
        topCtx.lineWidth = 8;
        topCtx.beginPath(); topCtx.moveTo(x1 + ox, y1 + oy); topCtx.lineTo(x2 + ox, y2 + oy); topCtx.stroke();
        topCtx.restore();

        topCtx.save();
        topCtx.globalCompositeOperation = 'destination-out';
        topCtx.lineCap = 'round';
        topCtx.lineWidth = 5;
        topCtx.beginPath(); topCtx.moveTo(x1 + ox, y1 + oy); topCtx.lineTo(x2 + ox, y2 + oy); topCtx.stroke();
        topCtx.restore();
      });

      ZenFX.spawnParticles(x2, y2, 2, '#d6cbb5', 1.6);
    } else {
      topCtx.save();
      topCtx.globalCompositeOperation = 'destination-out';
      topCtx.lineCap = 'round';
      topCtx.lineJoin = 'round';
      topCtx.lineWidth = 46;
      topCtx.shadowBlur = 12;
      topCtx.shadowColor = '#000';
      topCtx.beginPath(); topCtx.moveTo(x1, y1); topCtx.lineTo(x2, y2); topCtx.stroke();
      topCtx.restore();
    }
  }

  // Управление (Pointer Events)
  topC.addEventListener('pointerdown', e => {
    if (!playing || roundCompleted) return;
    e.preventDefault();
    lockSheet();
    if (topC.setPointerCapture) { try { topC.setPointerCapture(e.pointerId); } catch (err) {} }
    ZenFX.ensureAudio();
    drawing = true;
    document.getElementById('hint').style.opacity = '0';
    lastX = e.clientX;
    lastY = e.clientY;
    drawStroke(lastX, lastY, lastX + 0.1, lastY + 0.1);
  });

  topC.addEventListener('pointermove', e => {
    if (!drawing || !playing || roundCompleted) return;
    const speed = Math.hypot(e.clientX - lastX, e.clientY - lastY);
    drawStroke(lastX, lastY, e.clientX, e.clientY);
    ZenFX.updateFrictionSound(mode, speed);
    lastX = e.clientX;
    lastY = e.clientY;
    scheduleScan();
  });

  function endStroke(e) {
    if (e && topC.releasePointerCapture) { try { topC.releasePointerCapture(e.pointerId); } catch (err) {} }
    if (!drawing) return;
    drawing = false;
    lastX = null;
    lastY = null;
    ZenFX.stopFrictionSound();
    scanSurface(false);
  }
  topC.addEventListener('pointerup', endStroke);
  topC.addEventListener('pointercancel', endStroke);

  // Защита от скролла iOS/MAX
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

  // Кнопки интерфейса
  document.querySelectorAll('#mode-grid .lvl-btn').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('#mode-grid .lvl-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      mode = btn.dataset.mode;
      resetSurface();
    };
  });

  document.getElementById('btn-play').onclick = () => {
    lockSheet();
    ZenFX.ensureAudio();
    playing = true;
    document.getElementById('modal').classList.add('hidden');
    const hint = document.getElementById('hint');
    hint.classList.remove('hidden');
    hint.style.opacity = '1';
    resetSurface();
  };

  document.getElementById('btn-back').onclick = () => {
    playing = false;
    drawing = false;
    ZenFX.stopFrictionSound();
    document.getElementById('hint').classList.add('hidden');
    document.getElementById('btn-radar').classList.add('hidden');
    document.getElementById('done-modal').classList.add('hidden');
    document.getElementById('modal').classList.remove('hidden');
  };

  document.getElementById('btn-reset').onclick = resetSurface;
  document.getElementById('btn-again').onclick = resetSurface;

  document.getElementById('btn-next-mode').onclick = () => {
    const idx = MODES.findIndex(m => m.id === mode);
    const next = MODES[(idx + 1) % MODES.length];
    mode = next.id;
    document.querySelectorAll('#mode-grid .lvl-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
    resetSurface();
  };

  document.getElementById('btn-radar').onclick = () => scanSurface(true);

  document.getElementById('btn-sound').onclick = () => {
    ZenFX.soundEnabled = !ZenFX.soundEnabled;
    document.getElementById('btn-sound').textContent = ZenFX.soundEnabled ? '🔊' : '🔇';
    if (!ZenFX.soundEnabled) ZenFX.stopFrictionSound();
  };

  document.getElementById('btn-portal').onclick = () => { location.href = '../index.html'; };

  document.getElementById('btn-share').onclick = () => {
    const site = ['https:/', 'games.wolf-studio.ru'].join('/');
    const link = wa?.initData ? (site + '/?to=max_zentrace') : (site + '/');
    const text = 'Залипательный антистресс Zen Trace — наведи идеальный порядок!';
    if (wa?.shareMaxContent) wa.shareMaxContent({ text, link });
    else if (navigator.share) navigator.share({ title: 'Zen Trace', text, url: link }).catch(() => {});
    else {
      navigator.clipboard?.writeText(text + ' ' + link);
      alert('Ссылка скопирована в буфер обмена!');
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
        body: JSON.stringify({ action: 'feedback', gameId: 'zentrace', userId: save.uid, name: save.name, contact, text })
      });
      document.getElementById('fb-text').value = '';
      fbModal.classList.add('hidden');
      alert('Спасибо! Сообщение отправлено разработчику.');
    } catch (e) {
      alert('Не удалось отправить. Попробуйте позже.');
    } finally {
      btn.disabled = false; btn.textContent = 'Отправить';
    }
  };

  function loop(now) {
    requestAnimationFrame(loop);
    if (document.hidden) { tLast = now; return; }
    const dt = Math.min(0.05, (now - tLast) / 1000 || 0.016);
    tLast = now;
    ZenFX.drawFX(fxCtx, W, H, dt);
  }

  resize();
  requestAnimationFrame(loop);
})();

