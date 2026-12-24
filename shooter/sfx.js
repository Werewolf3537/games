window.GameSFX = {
  ctx: null,
  muted: false,
  noiseBuf: null,

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        this.ctx = new AC();
        const sr = this.ctx.sampleRate;
        this.noiseBuf = this.ctx.createBuffer(1, sr * 0.2, sr);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },

  shoot(combo = 1) {
    this.unlock();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. Глубокий низкий импульс выстрела
    const osc = this.ctx.createOscillator();
    const gOsc = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135 + Math.min(8, combo) * 7, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.11);
    const lowFlt = this.ctx.createBiquadFilter();
    lowFlt.type = 'lowpass';
    lowFlt.frequency.setValueAtTime(520, now);
    gOsc.gain.setValueAtTime(0.36, now);
    gOsc.gain.exponentialRampToValueAtTime(0.001, now + 0.115);
    osc.connect(lowFlt); lowFlt.connect(gOsc); gOsc.connect(this.ctx.destination);
    osc.start(now); osc.stop(now + 0.12);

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
    const click = (t, f1, f2, vol) => {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(f1, t);
      o.frequency.exponentialRampToValueAtTime(f2, t + 0.055);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      o.connect(g); g.connect(this.ctx.destination);
      o.start(t); o.stop(t + 0.065);
    };
    // 1. Щелчок выброса пустой обоймы
    click(now, 420, 140, 0.18);
    // 2. Плавный набор заряда батареи
    const hum = this.ctx.createOscillator();
    const gHum = this.ctx.createGain();
    hum.type = 'sine';
    hum.frequency.setValueAtTime(110, now + 0.08);
    hum.frequency.exponentialRampToValueAtTime(340, now + durSec * 0.88);
    gHum.gain.setValueAtTime(0.09, now + 0.08);
    gHum.gain.exponentialRampToValueAtTime(0.001, now + durSec * 0.9);
    hum.connect(gHum); gHum.connect(this.ctx.destination);
    hum.start(now + 0.08); hum.stop(now + durSec * 0.92);
    // 3. Двойной металлический щелчок фиксации новой обоймы и досыла
    const tEnd = now + Math.max(0.25, durSec - 0.14);
    click(tEnd, 280, 620, 0.22);
    click(tEnd + 0.07, 520, 920, 0.24);
  }
};
