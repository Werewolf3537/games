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

    const buildPool = (files, role, angry = false) => {
      if (!angry && useImg && files && files.length) {
        return files.map(f => this.loadImg(`assets/target/${f}`, this.generateTarget(role, style, 0, tSet, false)));
      }
      return [0, 1, 2].map(i => ({ img: this.generateTarget(role, style, i, tSet, angry) }));
    };

    return {
      normals: buildPool(a.targetsNormal, 'normal', false),
      angryNormals: buildPool(a.targetsNormal, 'normal', true),
      clocks: buildPool(a.targetsClock, 'clock', false),
      zeros: buildPool(a.targetsZero, 'zero', false),
      twins: [{ img: this.generateTarget('twin', style, 0, tSet, false) }]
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
      cyber:     { wall: '#18152e', winTop: '#2b4c7e', winBot: '#72b5e8', frame: '#0d0b1a', floor: '#110e24', neon: ['#00f5d4', '#ffbe0b', '#ff6b6b'] },
      synthwave: { wall: '#261438', winTop: '#6b2d5c', winBot: '#ff8e53', frame: '#140921', floor: '#1a0d29', neon: ['#ffbe0b', '#00f5d4', '#ff758f'] },
      matrix:    { wall: '#122620', winTop: '#2b5848', winBot: '#88d4b4', frame: '#091411', floor: '#0d1c17', neon: ['#ffbe0b', '#00f5d4', '#ff8c42'] },
      nebula:    { wall: '#1a203d', winTop: '#354f85', winBot: '#8ecae6', frame: '#0e1226', floor: '#131830', neon: ['#ffbe0b', '#00f5d4', '#c77dff'] },
      toxic:     { wall: '#221c35', winTop: '#4a5568', winBot: '#a0aec0', frame: '#120e1f', floor: '#181326', neon: ['#ccff00', '#ffbe0b', '#00f5d4'] },
      inferno:   { wall: '#2e1620', winTop: '#7c3626', winBot: '#f4a261', frame: '#170a10', floor: '#210f17', neon: ['#ffbe0b', '#00f5d4', '#ff9f1c'] }
    };
    const p = palettes[style] || palettes.cyber;
    const c = document.createElement('canvas');
    c.width = 2048; c.height = 1024;
    const ctx = c.getContext('2d');

    // Стены и пол офиса
    ctx.fillStyle = p.wall;
    ctx.fillRect(0, 0, 2048, 660);
    ctx.fillStyle = p.floor;
    ctx.fillRect(0, 660, 2048, 364);

    // Потолочные лампы дневного света
    for (let lx = 64; lx < 2048; lx += 256) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.fillRect(lx, 170, 128, 12);
    }

    // 4 секции по 512px: панорамное окно + простенок с маркерной доской и стикерами
    const stickerCols = ['#ffbe0b', '#ff6b6b', '#00f5d4', '#aacc00', '#ff9f1c'];
    for (let sec = 0; sec < 4; sec++) {
      const bx = sec * 512;

      // Панорамное окно (ширина 270px)
      const wx = bx + 28, wy = 240, ww = 270, wh = 360;
      const sky = ctx.createLinearGradient(0, wy, 0, wy + wh);
      sky.addColorStop(0, p.winTop);
      sky.addColorStop(1, p.winBot);
      ctx.fillStyle = sky;
      ctx.fillRect(wx, wy, ww, wh);

      // Силуэты зданий за окном
      ctx.fillStyle = 'rgba(15, 20, 40, 0.35)';
      ctx.fillRect(wx + 20, wy + 210, 55, 150);
      ctx.fillRect(wx + 90, wy + 170, 68, 190);
      ctx.fillRect(wx + 175, wy + 230, 72, 130);

      // Оконные рамы и переплёты
      ctx.strokeStyle = p.frame;
      ctx.lineWidth = 8;
      ctx.strokeRect(wx, wy, ww, wh);
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(wx + ww / 2, wy); ctx.lineTo(wx + ww / 2, wy + wh);
      ctx.moveTo(wx, wy + wh * 0.35); ctx.lineTo(wx + ww, wy + wh * 0.35);
      ctx.stroke();

      // Простенок: белая маркерная доска + стикеры
      const boardX = bx + 324, boardY = 275, boardW = 162, boardH = 190;
      ctx.fillStyle = '#f4f6fb';
      ctx.fillRect(boardX, boardY, boardW, boardH);
      ctx.strokeStyle = '#9aa5b4';
      ctx.lineWidth = 5;
      ctx.strokeRect(boardX, boardY, boardW, boardH);

      // График KPI на доске
      ctx.strokeStyle = '#ff2a55';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(boardX + 18, boardY + 145);
      ctx.lineTo(boardX + 55, boardY + 115);
      ctx.lineTo(boardX + 95, boardY + 128);
      ctx.lineTo(boardX + 142, boardY + 75);
      ctx.stroke();

      // Разноцветные стикеры на доске и рядом на стене
      for (let s = 0; s < 7; s++) {
        const sx = boardX + 14 + (s % 4) * 35 + ((sec + s) % 3) * 3;
        const sy = boardY + 16 + Math.floor(s / 4) * 36;
        ctx.save();
        ctx.translate(sx + 12, sy + 12);
        ctx.rotate(((s % 3) - 1) * 0.12);
        ctx.fillStyle = stickerCols[(s + sec) % stickerCols.length];
        ctx.fillRect(-12, -12, 24, 24);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(-8, -5, 16, 2);
        ctx.fillRect(-8, 1, 11, 2);
        ctx.restore();
      }

      // Офисный стол и монитор внизу
      ctx.fillStyle = '#2d243b';
      ctx.fillRect(bx + 60, 625, 390, 14);
      ctx.fillStyle = '#181424';
      ctx.fillRect(bx + 190, 565, 84, 50);
      ctx.fillStyle = p.neon[sec % p.neon.length];
      ctx.fillRect(bx + 195, 570, 74, 40);
      ctx.fillStyle = '#181424';
      ctx.fillRect(bx + 225, 615, 14, 10);
    }

    // Лёгкая разметка пола
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 2;
    for (let y = 690; y < 1024; y += 52) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(2048, y); ctx.stroke();
    }
    return c;
  },

  generateTarget(role, style = 'cyber', variant = 0, tSet = 0, angry = false) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const colMap = {
      cyber: '#00f5d4',
      synthwave: '#00f5d4',
      matrix: '#ff2a6d',
      nebula: '#ffbe0b',
      toxic: '#00e5ff',
      inferno: '#00f5d4'
    };
    const mainCol = angry ? '#ff1e42' : (colMap[style] || '#00f5d4');

    if (role === 'clock') {
      ctx.shadowColor = '#ffbe0b'; ctx.shadowBlur = 22;
      ctx.fillStyle = '#3b2006'; ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(64, 64, 38, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = '#fff';
      ctx.fillRect(46, 54, 32, 26);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(78, 66, 8, -Math.PI / 2, Math.PI / 2); ctx.stroke();
      ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(54, 48); ctx.quadraticCurveTo(50, 42, 55, 36);
      ctx.moveTo(66, 48); ctx.quadraticCurveTo(62, 42, 67, 36);
      ctx.stroke();
      return c;
    }

    if (role === 'twin') {
      ctx.shadowColor = '#b5179e'; ctx.shadowBlur = 20;
      ctx.fillStyle = '#7209b7'; ctx.strokeStyle = '#00b4ff'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(44, 66, 28, 0, Math.PI * 2);
      ctx.arc(84, 66, 28, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = '#090414'; ctx.strokeStyle = '#090414'; ctx.lineWidth = 3;
      [44, 84].forEach(cx => {
        ctx.beginPath(); ctx.moveTo(cx - 11, 56); ctx.lineTo(cx - 2, 51); ctx.moveTo(cx + 11, 56); ctx.lineTo(cx + 2, 51); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx - 6, 63, 3.5, 0, Math.PI * 2); ctx.arc(cx + 6, 63, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cx, 79, 7, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
      });
      return c;
    }

    if (role === 'zero') {
      ctx.shadowColor = '#ff0055'; ctx.shadowBlur = 16;
      ctx.fillStyle = '#240b2e'; ctx.strokeStyle = '#ff2a55'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(64, 64, 35, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = '#ff2a55';
      ctx.fillRect(42, 53, 18, 10); ctx.fillRect(68, 53, 18, 10); ctx.fillRect(58, 55, 12, 3);
      ctx.strokeStyle = '#ffbe0b'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(64, 72, 11, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
      return c;
    }

    ctx.shadowColor = mainCol; ctx.shadowBlur = angry ? 24 : 16;
    ctx.strokeStyle = angry ? '#ffbe0b' : '#fff'; ctx.lineWidth = 3; ctx.fillStyle = mainCol;
    ctx.beginPath();
    if (variant === 0) {
      ctx.arc(64, 64, 38, 0, Math.PI * 2);
    } else if (variant === 1) {
      ctx.roundRect(28, 30, 72, 68, 26);
    } else {
      ctx.roundRect(30, 30, 68, 68, tSet === 2 ? 22 : 12);
    }
    ctx.fill(); ctx.stroke();

    // Офисный галстук снизу
    ctx.shadowBlur = 0; ctx.fillStyle = angry ? '#ff2a55' : '#7209b7';
    ctx.beginPath(); ctx.moveTo(64, 86); ctx.lineTo(58, 99); ctx.lineTo(64, 105); ctx.lineTo(70, 99); ctx.closePath(); ctx.fill();

    // Мимика: весёлые лентяи в обычном режиме -> грустные и плачущие при АВРАЛе!
    ctx.fillStyle = '#090414'; ctx.strokeStyle = '#090414'; ctx.lineWidth = 3.5;
    if (angry) {
      // Грустные брови домиком
      ctx.beginPath(); ctx.moveTo(41, 51); ctx.lineTo(56, 44); ctx.moveTo(87, 51); ctx.lineTo(72, 44); ctx.stroke();
      // Грустные глаза
      ctx.beginPath(); ctx.arc(50, 57, 5, 0, Math.PI * 2); ctx.arc(78, 57, 5, 0, Math.PI * 2); ctx.fill();
      // Дрожащий грустный рот дугой вниз
      ctx.beginPath(); ctx.arc(64, 83, 13, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
      // Слёзы из глаз
      ctx.fillStyle = '#00e5ff';
      ctx.beginPath(); ctx.arc(44, 68, 3.5, 0, Math.PI * 2); ctx.arc(43, 77, 2.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(84, 68, 3.5, 0, Math.PI * 2); ctx.arc(85, 77, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (tSet === 1) {
      // Очки и довольная улыбка
      ctx.strokeRect(41, 49, 18, 12); ctx.strokeRect(69, 49, 18, 12);
      ctx.beginPath(); ctx.moveTo(59, 55); ctx.lineTo(69, 55); ctx.stroke();
      ctx.beginPath(); ctx.arc(64, 68, 13, 0.12 * Math.PI, 0.88 * Math.PI); ctx.stroke();
    } else {
      // Весёлая рожица с широкой улыбкой
      ctx.beginPath(); ctx.arc(50, 54, 5.5, 0, Math.PI * 2); ctx.arc(78, 54, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(64, 67, 13, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    }
    return c;
  }
};
