window.ZenFX = {
  ac: null,
  noiseNode: null,
  filterNode: null,
  gainNode: null,
  soundEnabled: true,
  particles: [],
  pings: [],

  ensureAudio() {
    if (!this.ac) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      this.ac = new C();

      const bufSize = this.ac.sampleRate * 2;
      const buf = this.ac.createBuffer(1, bufSize, this.ac.sampleRate);
      const out = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) out[i] = Math.random() * 2 - 1;

      this.noiseNode = this.ac.createBufferSource();
      this.noiseNode.buffer = buf;
      this.noiseNode.loop = true;

      this.filterNode = this.ac.createBiquadFilter();
      this.filterNode.type = 'bandpass';
      this.filterNode.frequency.value = 800;
      this.filterNode.Q.value = 1.4;

      this.gainNode = this.ac.createGain();
      this.gainNode.gain.value = 0;

      this.noiseNode.connect(this.filterNode);
      this.filterNode.connect(this.gainNode);
      this.gainNode.connect(this.ac.destination);
      this.noiseNode.start();
    }
    if (this.ac.state !== 'running') this.ac.resume().catch(() => {});
    return this.ac;
  },

  updateFrictionSound(mode, speed) {
    if (!this.soundEnabled) return;
    const ac = this.ensureAudio();
    if (!ac || !this.gainNode) return;

    const norm = Math.min(speed, 38) / 38;
    const now = ac.currentTime;

    if (mode === 'snow') {
      this.filterNode.type = 'bandpass';
      this.filterNode.frequency.setTargetAtTime(580 + norm * 880, now, 0.03);
      this.filterNode.Q.value = 1.8;
      this.gainNode.gain.setTargetAtTime(norm * 0.16, now, 0.04);
    } else if (mode === 'sand') {
      this.filterNode.type = 'highpass';
      this.filterNode.frequency.setTargetAtTime(1400 + norm * 1600, now, 0.03);
      this.filterNode.Q.value = 0.9;
      this.gainNode.gain.setTargetAtTime(norm * 0.12, now, 0.04);
    } else {
      this.filterNode.type = 'bandpass';
      this.filterNode.frequency.setTargetAtTime(2200 + norm * 1100, now, 0.03);
      this.filterNode.Q.value = 4.2;
      this.gainNode.gain.setTargetAtTime(norm * 0.09, now, 0.04);
    }
  },

  stopFrictionSound() {
    if (this.gainNode && this.ac) {
      this.gainNode.gain.setTargetAtTime(0, this.ac.currentTime, 0.06);
    }
  },

  playChime() {
    if (!this.soundEnabled) return;
    const ac = this.ensureAudio();
    if (!ac) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = ac.currentTime + idx * 0.09;
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.14, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);
      o.connect(g);
      g.connect(ac.destination);
      o.start(t);
      o.stop(t + 0.7);
    });
  },

  addNoise(ctx, W, H, alpha, density) {
    const count = Math.floor((W * H) / density);
    for (let i = 0; i < count; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      const r = Math.random() * 1.8 + 0.5;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 0.65})`;
      ctx.fillRect(x, y, r, r);
    }
  },

  renderSurface(bgCtx, topCtx, W, H, mode) {
    topCtx.globalCompositeOperation = 'source-over';
    bgCtx.clearRect(0, 0, W, H);
    topCtx.clearRect(0, 0, W, H);

    if (mode === 'snow') {
      const grad = bgCtx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#334155');
      grad.addColorStop(1, '#1e293b');
      bgCtx.fillStyle = grad;
      bgCtx.fillRect(0, 0, W, H);

      bgCtx.strokeStyle = 'rgba(15, 23, 42, 0.36)';
      bgCtx.lineWidth = 1.5;
      const tile = 48;
      for (let x = 0; x < W; x += tile) {
        bgCtx.beginPath(); bgCtx.moveTo(x, 0); bgCtx.lineTo(x, H); bgCtx.stroke();
      }
      for (let y = 0; y < H; y += tile) {
        bgCtx.beginPath(); bgCtx.moveTo(0, y); bgCtx.lineTo(W, y); bgCtx.stroke();
      }
      this.addNoise(bgCtx, W, H, 0.05, 85);

      const snowGrad = topCtx.createLinearGradient(0, 0, 0, H);
      snowGrad.addColorStop(0, '#f8fafc');
      snowGrad.addColorStop(1, '#e2e8f0');
      topCtx.fillStyle = snowGrad;
      topCtx.fillRect(0, 0, W, H);
      this.addNoise(topCtx, W, H, 0.14, 48);
    } else if (mode === 'sand') {
      bgCtx.fillStyle = '#a89882';
      bgCtx.fillRect(0, 0, W, H);
      this.addNoise(bgCtx, W, H, 0.08, 55);

      topCtx.fillStyle = '#e7dec8';
      topCtx.fillRect(0, 0, W, H);
      this.addNoise(topCtx, W, H, 0.1, 45);
    } else {
      const nightGrad = bgCtx.createLinearGradient(0, 0, 0, H);
      nightGrad.addColorStop(0, '#090d16');
      nightGrad.addColorStop(1, '#1e1b4b');
      bgCtx.fillStyle = nightGrad;
      bgCtx.fillRect(0, 0, W, H);

      const colors = ['rgba(251, 191, 36, 0.35)', 'rgba(56, 189, 248, 0.3)', 'rgba(244, 114, 182, 0.25)'];
      for (let i = 0; i < 36; i++) {
        bgCtx.beginPath();
        bgCtx.arc(Math.random() * W, Math.random() * H, Math.random() * 24 + 8, 0, Math.PI * 2);
        bgCtx.fillStyle = colors[i % colors.length];
        bgCtx.fill();
      }

      topCtx.fillStyle = 'rgba(203, 213, 225, 0.9)';
      topCtx.fillRect(0, 0, W, H);
      this.addNoise(topCtx, W, H, 0.18, 34);
    }
  },

  spawnParticles(x, y, count, color, speedScale) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 28,
        y: y + (Math.random() - 0.5) * 28,
        vx: (Math.random() - 0.5) * speedScale,
        vy: (Math.random() - 0.7) * speedScale,
        size: Math.random() * 2.8 + 1.4,
        alpha: 1,
        color
      });
    }
  },

  addPings(points) {
    points.forEach(p => {
      this.pings.push({ x: p.x, y: p.y, r: 6, life: 1.0 });
    });
  },

  drawFX(ctx, W, H, dt) {
    ctx.clearRect(0, 0, W, H);

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.06;
      p.alpha -= dt * 2.1;
      if (p.alpha <= 0) { this.particles.splice(i, 1); continue; }
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = this.pings.length - 1; i >= 0; i--) {
      const g = this.pings[i];
      g.r += dt * 42;
      g.life -= dt * 0.65;
      if (g.life <= 0) { this.pings.splice(i, 1); continue; }
      ctx.globalAlpha = g.life;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
  }
};
