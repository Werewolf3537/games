window.GameAssets = {
  STYLES: ['cyber', 'synthwave', 'matrix', 'nebula', 'toxic', 'inferno'],
  sessionStyle: null,
  sessionTargetSet: null,

  randomizeSession() {
    const otherStyles = this.STYLES.filter(s => s !== this.sessionStyle);
    this.sessionStyle = otherStyles[Math.floor(Math.random() * otherStyles.length)];
    const otherSets = [0, 1, 2].filter(s => s !== this.sessionTargetSet);
    this.sessionTargetSet = otherSets[Math.floor(Math.random() * otherSets.length)];
  },

  pickStyle(a) {
    if (a?.genStyle && a.genStyle !== 'random' && this.STYLES.includes(a.genStyle)) return a.genStyle;
    if (!this.sessionStyle) this.randomizeSession();
    return this.sessionStyle;
  },

  pickTargetSet() {
    if (this.sessionTargetSet === null) this.randomizeSession();
    return this.sessionTargetSet;
  },

  loadPano(cfg, mode = '3d', onReady) {
    const a = cfg?.assets || {};
    const style = this.pickStyle(a);
    const fallback = this.generateRandomPano(style);
    const holder = { img: fallback, ready: false };

    if (a.bgMode === 'gen') return holder;
    const list = mode === '2d' ? (a.bg2d || []) : (a.bg3d || []);
    if (!list.length) return holder;

    const file = list[Math.floor(Math.random() * list.length)];
    const img = new Image();
    img.onload = () => {
      holder.img = img;
      holder.ready = true;
      if (onReady) onReady(img);
    };
    img.src = `assets/background/${file}`;
    return holder;
  },

  loadTargets(cfg) {
    const a = cfg?.assets || {};
    const style = this.pickStyle(a);
    const tSet = this.pickTargetSet();
    const useImg = a.targetMode !== 'gen';

    const buildPool = (files, role) => {
      if (useImg && files && files.length) {
        return files.map(f => this.loadImg(`assets/target/${f}`, this.generateTarget(role, style, 0, tSet)));
      }
      return [0, 1, 2].map(i => ({ img: this.generateTarget(role, style, i, tSet) }));
    };

    return {
      normals: buildPool(a.targetsNormal, 'normal'),
      clocks: buildPool(a.targetsClock, 'clock'),
      zeros: buildPool(a.targetsZero, 'zero')
    };
  },

  loadImg(url, fallback) {
    const h = { img: fallback };
    const img = new Image();
    img.onload = () => { h.img = img; };
    img.src = url;
    return h;
  },

  generateRandomPano(style = 'cyber') {
    const palettes = {
      cyber:     { top: '#050112', mid: '#2b0947', glow: '#ff2a85', neon: ['#00f5d4', '#ff2a85', '#ffbe0b'], grid: 'rgba(0,245,212,0.2)' },
      synthwave: { top: '#0d0221', mid: '#541388', glow: '#ff6b35', neon: ['#ffbe0b', '#ff006e', '#3a86ff'], grid: 'rgba(255,0,110,0.3)' },
      matrix:    { top: '#010a04', mid: '#042411', glow: '#00ff66', neon: ['#00ff66', '#00b347', '#80ffaa'], grid: 'rgba(0,255,102,0.22)' },
      nebula:    { top: '#060818', mid: '#1b1f4b', glow: '#4cc9f0', neon: ['#4cc9f0', '#b5179e', '#f72585'], grid: 'rgba(76,201,240,0.16)' },
      toxic:     { top: '#080312', mid: '#1d0d38', glow: '#aacc00', neon: ['#ccff00', '#9d4edd', '#00f5d4'], grid: 'rgba(204,255,0,0.2)' },
      inferno:   { top: '#120206', mid: '#3d0814', glow: '#ff5400', neon: ['#ff9e00', '#ff0054', '#ffbd00'], grid: 'rgba(255,84,0,0.24)' }
    };
    const p = palettes[style] || palettes.cyber;
    const seed = Math.random() * 100;
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 1024;
    const ctx = c.getContext('2d');

    const sky = ctx.createLinearGradient(0, 0, 0, 1024);
    sky.addColorStop(0, p.top); sky.addColorStop(0.48, p.mid);
    sky.addColorStop(0.55, p.glow); sky.addColorStop(1, p.top);
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 2048, 1024);

    // Светило / портал по стилю
    const sunX = 350 + Math.random() * 1350;
    ctx.fillStyle = p.glow; ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.arc(sunX, 420, 145, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = p.neon[0]; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(sunX, 420, 115, 0, Math.PI * 2); ctx.stroke();

    if (style === 'nebula') {
      for (let i = 0; i < 140; i++) {
        ctx.fillStyle = p.neon[i % p.neon.length];
        ctx.fillRect(Math.random() * 2048, Math.random() * 900, 3, 3);
      }
    } else {
      for (let x = 0; x < 2048; x += 64) {
        const h = style === 'synthwave'
          ? 70 + Math.abs(Math.sin(x * 0.008 + seed)) * 160
          : 120 + Math.abs(Math.sin(x * 0.014 + seed) * Math.cos(x * 0.005)) * 250;
        const y = 555 - h;
        ctx.fillStyle = '#060310'; ctx.fillRect(x + 3, y, 58, h + 130);
        const col = p.neon[Math.floor((x / 64 + seed) % p.neon.length)];
        ctx.strokeStyle = col; ctx.lineWidth = 2;
        ctx.strokeRect(x + 11, y + 18, 14, h * 0.42);
        ctx.fillStyle = col;
        for (let wy = y + 24; wy < y + h * 0.4; wy += 16) ctx.fillRect(x + 15, wy, 6, 8);
      }
    }

    ctx.strokeStyle = p.grid;
    for (let y = 575; y < 1024; y += 38) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(2048, y); ctx.stroke();
    }
    return c;
  },

  generateTarget(role, style = 'cyber', variant = 0, tSet = 0) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    // Контрастные цвета целей: на зелёном фоне (matrix/toxic) — ярко-малиновый/голубой, на тёплом — бирюзовый
    const colMap = {
      cyber: '#00f5d4',
      synthwave: '#00f5d4',
      matrix: '#ff2a6d',
      nebula: '#ffbe0b',
      toxic: '#00e5ff',
      inferno: '#00f5d4'
    };
    const mainCol = colMap[style] || '#00f5d4';

    if (role === 'clock') {
      ctx.shadowColor = '#ffbe0b'; ctx.shadowBlur = 22;
      ctx.fillStyle = '#1f1404'; ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(64, 66, 36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(64, 66); ctx.lineTo(64, 44); ctx.moveTo(64, 66); ctx.lineTo(80, 66); ctx.stroke();
      return c;
    }
    if (role === 'zero') {
      ctx.shadowColor = '#ff0055'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#120624'; ctx.strokeStyle = '#ff0055'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(64, 64, 34, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff0055'; ctx.fillRect(46, 56, 12, 6); ctx.fillRect(70, 56, 12, 6);
      return c;
    }

    ctx.shadowColor = mainCol; ctx.shadowBlur = 20;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.fillStyle = mainCol;
    if (tSet === 1) {
      if (variant === 0) {
        ctx.beginPath(); ctx.arc(64, 64, 36, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#090414'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(64, 64, 18, 0, Math.PI * 2); ctx.stroke();
      } else if (variant === 1) {
        ctx.beginPath(); ctx.moveTo(64, 18); ctx.lineTo(106, 98); ctx.lineTo(64, 82); ctx.lineTo(22, 98);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          ctx.lineTo(64 + Math.cos(a) * 42, 64 + Math.sin(a) * 42);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#090414'; ctx.fillRect(52, 52, 24, 24);
      }
    } else if (tSet === 2) {
      if (variant === 0) {
        ctx.beginPath(); ctx.arc(64, 58, 34, Math.PI, 0); ctx.lineTo(98, 96); ctx.lineTo(80, 84);
        ctx.lineTo(64, 96); ctx.lineTo(48, 84); ctx.lineTo(30, 96); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#090414'; ctx.beginPath(); ctx.arc(52, 56, 7, 0, Math.PI * 2); ctx.arc(76, 56, 7, 0, Math.PI * 2); ctx.fill();
      } else if (variant === 1) {
        ctx.lineWidth = 8; ctx.strokeStyle = mainCol;
        ctx.beginPath(); ctx.arc(64, 64, 38, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(64, 64, 22, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(72, 16); ctx.lineTo(34, 68); ctx.lineTo(62, 68); ctx.lineTo(52, 112); ctx.lineTo(94, 58); ctx.lineTo(66, 58);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    } else {
      if (variant === 0) {
        ctx.beginPath(); ctx.roundRect(38, 28, 52, 72, 16); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#090414'; ctx.fillRect(48, 46, 32, 10); ctx.fillRect(48, 68, 32, 10);
      } else if (variant === 1) {
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const r = i % 2 === 0 ? 48 : 16, a = (i * Math.PI) / 4;
          ctx.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(64, 18); ctx.lineTo(104, 64); ctx.lineTo(64, 110); ctx.lineTo(24, 64);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#090414'; ctx.beginPath(); ctx.arc(64, 64, 14, 0, Math.PI * 2); ctx.fill();
      }
    }
    return c;
  }
};
