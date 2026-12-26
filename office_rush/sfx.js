window.GameSFX = {
  ctx: null,
  muted: false,
  noiseBuf: null,

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        const len = this.ctx.sampleRate * 0.15;
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx && this.ctx.state !== 'running') {
      this.ctx.resume().catch(() => {});
    }
  },

  shoot(combo = 1) {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Мягкий упругий щелчок степлера / поп-импульс
    const osc = this.ctx.createOscillator();
    const gOsc = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290 + Math.min(8, combo) * 18, now);
    osc.frequency.exponentialRampToValueAtTime(75, now + 0.085);
    const lowFlt = this.ctx.createBiquadFilter();
    lowFlt.type = 'lowpass';
    lowFlt.frequency.setValueAtTime(950, now);
    gOsc.gain.setValueAtTime(0.32, now);
    gOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(lowFlt); lowFlt.connect(gOsc); gOsc.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.095);

    // 2. Плотный низко-средний разряд
    if (this.noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(820, now);
      flt.Q.value = 1.4;
      const gNoise = this.ctx.createGain();
      gNoise.gain.setValueAtTime(0.25, now);
      gNoise.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      src.connect(flt); flt.connect(gNoise); gNoise.connect(this.ctx.destination);
      src.start(now); src.stop(now + 0.08);
    }
  },

  bonus() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    [520, 780].forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      g.gain.setValueAtTime(0.16, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.14);
      osc.connect(g); g.connect(this.ctx.destination);
      osc.start(now + idx * 0.06); osc.stop(now + idx * 0.06 + 0.15);
    });
  },

  gloryKill() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);
    g.gain.setValueAtTime(0.42, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.26);
    this.bonus();
  },

  boom() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.36);
    g.gain.setValueAtTime(0.48, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.4);
  },

  zero() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.linearRampToValueAtTime(48, now + 0.22);
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.24);
  },

  empty() {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(90, now + 0.035);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g); g.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.045);
  },

  reload(durSec = 2.0) {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const ticks = 6;
    const step = (durSec * 0.88) / ticks;
    for (let i = 0; i < ticks; i++) {
      const t = now + i * step;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'triangle';
      // Чередование двух спокойных тембров: ТИК (680 Гц) / ТАК (510 Гц)
      const pitch = (i % 2 === 0) ? 680 : 510;
      o.frequency.setValueAtTime(pitch, t);
      o.frequency.exponentialRampToValueAtTime(pitch * 0.72, t + 0.035);
      g.gain.setValueAtTime(0.2, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t); o.stop(t + 0.045);
    }
  }
};
