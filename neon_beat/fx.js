window.BeatFX = {
  ac: null, beatIdx: 0, stars: [], bodies: [], fx: [], waves: [],
  notes: [261.6, 329.6, 392.0, 523.3, 392.0, 329.6],
  pCols: ['#38bdf8', '#a855f7', '#ec4899', '#f59e0b', '#10b981'],

  initSpace(W, H) {
    const mob = W <= 768;
    this.stars = Array.from({ length: mob ? 28 : 50 }, () => ({
      a: Math.random() * 6.28, d: Math.random(), s: 0.5 + Math.random() * 0.9
    }));
    this.bodies = Array.from({ length: mob ? 4 : 6 }, (_, i) => this.makeBody(i % 2 === 0, Math.random()));
  },

  makeBody(isPlanet, d = 0.04) {
    const pts = Array.from({ length: 7 }, (_, i) => {
      const a = (i / 7) * 6.28;
      const r = 0.7 + Math.random() * 0.5;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
    return {
      isPlanet, a: Math.random() * 6.28, d,
      s: isPlanet ? 0.22 : (0.35 + Math.random() * 0.25),
      sz: isPlanet ? (18 + Math.random() * 16) : (8 + Math.random() * 8),
      col: this.pCols[Math.floor(Math.random() * this.pCols.length)],
      ring: isPlanet && Math.random() > 0.45,
      rot: Math.random() * 6.28, pts
    };
  },

  beep(freq, dur = 0.13, type = 'triangle') {
    if (!this.ac) { const C = window.AudioContext || window.webkitAudioContext; if (C) this.ac = new C(); }
    if (!this.ac) return;
    if (this.ac.state !== 'running') this.ac.resume().catch(() => {});
    const o = this.ac.createOscillator(), g = this.ac.createGain(), t = this.ac.currentTime;
    o.type = type; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ac.destination); o.start(t); o.stop(t + dur);
  },

  shockSound() {
    this.beep(95, 0.32, 'sawtooth');
    setTimeout(() => this.beep(65, 0.28, 'square'), 60);
  },

  playNote() { this.beep(this.notes[this.beatIdx++ % this.notes.length]); },

  spawnHit(x, y, r, col, perf) {
    this.flash = { x, y, r: r * (perf ? 2.1 : 1.65), col, a: perf ? 0.85 : 0.65 };
    if (this.waves.length < 10) {
      this.waves.push({ x, y, r, col, a: 1, lw: perf ? 7 : 5 });
      this.waves.push({ x, y, r: r * 0.82, col: '#fff', a: 0.95, lw: 3 });
    }
    const mode = Math.floor(Math.random() * 3);
    const cnt = innerWidth <= 768 ? (perf ? 20 : 12) : (perf ? 32 : 20);
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * 6.28 + Math.random() * 0.25, sp = (perf ? 160 : 115) + Math.random() * 240;
      this.fx.push({
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (mode === 0 ? 55 : 0),
        g: 0, col: i % 4 === 0 ? '#fff' : col,
        mode, sz: perf ? 5.5 : 4.2, life: 0.62
      });
    }
  },

  spawnTextBurst(x, y, col = '#38bdf8') {
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * 6.28;
      const sp = 70 + Math.random() * 160;
      this.fx.push({
        x: x + (Math.random() - 0.5) * 64,
        y: y + (Math.random() - 0.5) * 18,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        g: 160, col: i % 3 === 0 ? '#fff' : col,
        mode: 0, sz: 4.5, life: 0.55
      });
    }
  },

  spawnCrumble(x, y, r, col) {
    const cnt = innerWidth <= 768 ? 14 : 22;
    for (let i = 0; i < cnt; i++) {
      const a = (i / cnt) * 6.28 + (Math.random() - 0.5) * 0.2;
      this.fx.push({
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r,
        vx: Math.cos(a) * (30 + Math.random() * 55),
        vy: -25 + Math.random() * 55,
        g: 480, col, mode: 3, sz: 7.5, life: 0.85
      });
    }
  },

  drawRingLightning(ctx, cx, cy, ringR) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#fde047';
    if (innerWidth > 768) { ctx.shadowColor = '#38bdf8'; ctx.shadowBlur = 16; }
    ctx.lineWidth = 3.2;

    // Зигзаг по самой окружности сужающегося кольца
    const segs = 28;
    ctx.beginPath();
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * 6.28;
      const jag = (i % 2 === 0 ? 1 : -1) * (5 + Math.random() * 11);
      const r = Math.max(4, ringR + jag);
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Короткие искры наружу от кольца
    ctx.lineWidth = 2;
    for (let b = 0; b < 4; b++) {
      const ang = Math.random() * 6.28;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * ringR, cy + Math.sin(ang) * ringR);
      ctx.lineTo(cx + Math.cos(ang + 0.15) * (ringR + 18), cy + Math.sin(ang + 0.15) * (ringR + 18));
      ctx.stroke();
    }
    ctx.restore();
  },

  drawSwipeArrow(ctx, cx, cy, targetR, dir, col, alpha = 1) {
    const angles = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
    const ang = angles[dir] ?? 0;
    const sz = targetR * 0.56;
    const pulse = 1 + Math.sin(performance.now() * 0.018) * 0.08;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.scale(pulse, pulse);

    const drawShape = () => {
      ctx.beginPath();
      ctx.moveTo(-sz * 0.72, -sz * 0.26);
      ctx.lineTo(sz * 0.08, -sz * 0.26);
      ctx.lineTo(sz * 0.08, -sz * 0.62);
      ctx.lineTo(sz * 0.78, 0);
      ctx.lineTo(sz * 0.08, sz * 0.62);
      ctx.lineTo(sz * 0.08, sz * 0.26);
      ctx.lineTo(-sz * 0.72, sz * 0.26);
      ctx.closePath();
    };

    drawShape();
    ctx.fillStyle = col;
    ctx.globalAlpha *= 0.38;
    ctx.fill();

    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.lineJoin = 'round';
    ctx.strokeStyle = col;
    ctx.lineWidth = 6.5;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();
  },

  drawBg(ctx, W, H, cx, cy, dt, skill) {
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, W, H);
    const maxR = Math.max(W, H) * 0.7;

    this.stars.forEach(s => {
      s.d += dt * s.s * (0.55 + skill * 0.5);
      if (s.d > 1) { s.d = 0.02; s.a = Math.random() * 6.28; }
      const r1 = s.d * maxR, r2 = r1 * 1.13;
      ctx.strokeStyle = 'rgba(148,163,184,' + (s.d * 0.6) + ')';
      ctx.lineWidth = 1 + s.d * 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(s.a) * r1, cy + Math.sin(s.a) * r1);
      ctx.lineTo(cx + Math.cos(s.a) * r2, cy + Math.sin(s.a) * r2);
      ctx.stroke();
    });

    this.bodies.forEach((b, idx) => {
      b.d += dt * b.s * (0.35 + skill * 0.35);
      b.rot += dt * 0.5;
      if (b.d > 1.15) { this.bodies[idx] = this.makeBody(b.isPlanet, 0.03); return; }
      const dist = b.d * maxR, bx = cx + Math.cos(b.a) * dist, by = cy + Math.sin(b.a) * dist;
      const rad = b.sz * (0.2 + b.d * 1.3);
      ctx.save(); ctx.translate(bx, by); ctx.globalAlpha = Math.min(0.85, b.d * 1.4);
      if (b.isPlanet) {
        const g = ctx.createRadialGradient(-rad * 0.3, -rad * 0.3, rad * 0.1, 0, 0, rad);
        g.addColorStop(0, b.col); g.addColorStop(1, '#0f172a');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rad, 0, 6.28); ctx.fill();
        if (b.ring) {
          ctx.rotate(-0.4); ctx.strokeStyle = b.col; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(0, 0, rad * 1.7, rad * 0.45, 0, 0, 6.28); ctx.stroke();
        }
      } else {
        ctx.rotate(b.rot); ctx.fillStyle = '#334155'; ctx.strokeStyle = '#64748b'; ctx.lineWidth = 1.5;
        ctx.beginPath();
        b.pts.forEach((p, i) => i ? ctx.lineTo(p.x * rad, p.y * rad) : ctx.moveTo(p.x * rad, p.y * rad));
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    });
  },

  drawParticles(ctx, dt) {
    if (this.flash && this.flash.a > 0) {
      const f = this.flash;
      const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.r);
      g.addColorStop(0, '#fff'); g.addColorStop(0.35, f.col); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f.a;
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fill(); ctx.restore();
      f.a -= dt * 3.2; f.r += 140 * dt;
    }
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.r += 280 * dt; w.a -= dt * 2.0;
      if (w.a <= 0) { this.waves.splice(i, 1); continue; }
      ctx.save(); ctx.globalAlpha = w.a; ctx.strokeStyle = w.col; ctx.lineWidth = w.lw || 3;
      ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, 6.28); ctx.stroke(); ctx.restore();
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const p = this.fx[i]; p.life -= dt;
      if (p.life <= 0) { this.fx.splice(i, 1); continue; }
      if (p.g) p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.save(); ctx.globalAlpha = Math.min(1, p.life * 1.8); ctx.strokeStyle = p.col; ctx.fillStyle = p.col;
      if (p.mode === 1) {
        ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x + (Math.random() - 0.5) * 28, p.y + (Math.random() - 0.5) * 28); ctx.stroke();
      } else if (p.mode === 3) {
        ctx.fillRect(p.x - p.sz / 2, p.y - p.sz / 2, p.sz, p.sz);
      } else { ctx.beginPath(); ctx.arc(p.x, p.y, p.sz || 3.5, 0, 6.28); ctx.fill(); }
      ctx.restore();
    }
  },

  drawAimHint(ctx, cx, cy, targetR, text, col, sway = false) {
    if (!text) return;
    ctx.save();
    const isMob = innerWidth <= 768;
    const fSize = isMob ? (text.length > 15 ? 21 : 34) : 36;
    const y = Math.max(85, cy - targetR - 36);
    const x = Math.max(130, Math.min(innerWidth - 130, cx));
    ctx.translate(x, y);
    if (sway) {
      const ang = Math.sin(performance.now() * 0.008) * 0.07;
      ctx.rotate(ang);
    }
    ctx.font = `900 ${fSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 7;
    ctx.strokeStyle = '#090d16';
    ctx.strokeText(text, 0, 0);
    if (!isMob) { ctx.shadowColor = col; ctx.shadowBlur = 14; }
    ctx.fillStyle = col;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  },

  drawLevelBanner(ctx, W, H, banner) {
    if (!banner || banner.t <= 0) return;
    const prog = 1 - banner.t / banner.maxT;
    const alpha = prog < 0.12 ? (prog / 0.12) : (prog > 0.75 ? Math.max(0, (1 - prog) / 0.25) : 1);
    const sway = banner.sway ? Math.sin(prog * Math.PI * 4) * 0.05 : 0;
    const sc = prog < 0.12 ? (0.75 + (prog / 0.12) * 0.25) : 1.0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(W / 2, H * 0.44);
    ctx.rotate(sway);
    ctx.scale(sc, sc);
    ctx.textAlign = 'center';

    const fSize = banner.size || 40;
    ctx.font = `900 ${fSize}px system-ui, sans-serif`;
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#070b14';
    ctx.strokeText(banner.text, 0, 0);
    if (innerWidth > 768) {
      ctx.shadowColor = banner.col || '#ffffff';
      ctx.shadowBlur = 22;
    }
    ctx.fillStyle = banner.col || '#ffffff';
    ctx.fillText(banner.text, 0, 0);
    ctx.restore();
  },

  drawStaticText(ctx, W, H, msg, msgCol) {
    if (!msg) return;
    ctx.save();
    ctx.fillStyle = msgCol;
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#070b14';
    const y = W <= 768 ? 118 : 88;
    ctx.strokeText(msg, W / 2, y);
    ctx.fillText(msg, W / 2, y);
    ctx.restore();
  }
};
