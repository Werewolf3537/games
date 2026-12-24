window.DEFAULT_CONFIG = {
  gameTitle: 'NEON SPIRIT 360',
  maxBot: {
    botUsername: '', // Например: 'wolf_arcade_bot' (без @)
    gameId: 'neon'   // Код игры в портале portal.html
  },
  accentColor: '#00f5d4',
  roundTime: 45,
  assets: {
    bgMode: 'auto',      // 'auto' (картинки, если есть, иначе генерация), 'image', 'gen'
    targetMode: 'auto',  // 'auto', 'image', 'gen'
    genStyle: 'cyber',   // 'cyber' | 'synthwave' | 'matrix' | 'nebula'
    bg3d: [],            // Список имён файлов из assets/background для 3D
    bg2d: [],            // Список имён файлов из assets/background для 2D
    targetsNormal: [],   // Обычные цели из assets/target
    targetsClock: [],    // Бонусные цели (+время) из assets/target
    targetsZero: []      // Штрафные цели из assets/target
  },
  maxAmmo: 8,
  baseReloadMs: 2000,
  baseLockMs: 130,
  // Пороги очков для прохождения уровней 1..5 (на 1-м круге сложности)
  levels: [
    { id: 1, name: 'Ур. 1: Переулок', targetScore: 1200, baseHp: 1, speedMult: 1.0, zeroChance: 0.14 },
    { id: 2, name: 'Ур. 2: Крыши',    targetScore: 2200, baseHp: 1, speedMult: 1.15, zeroChance: 0.18 },
    { id: 3, name: 'Ур. 3: Рынок',    targetScore: 3400, baseHp: 2, speedMult: 1.25, zeroChance: 0.20 },
    { id: 4, name: 'Ур. 4: Храм',     targetScore: 4800, baseHp: 2, speedMult: 1.38, zeroChance: 0.22 },
    { id: 5, name: 'Ур. 5: Цитадель', targetScore: 6500, baseHp: 3, speedMult: 1.50, zeroChance: 0.25 }
  ],
  difficulties: [
    { id: 0, title: 'I. НЕОН',     hpMult: 1,   scoreMult: 1,   reqMult: 1.0 },
    { id: 1, title: 'II. КОШМАР',  hpMult: 2.5, scoreMult: 2,   reqMult: 1.8 },
    { id: 2, title: 'III. АБСОЛЮТ', hpMult: 5,   scoreMult: 3.5, reqMult: 3.0 }
  ],
  bot: {
    enabled: true,
    name: 'CyberHunter_Bot',
    runsPerDay: 3, // Сколько раз в день бот «играет» и пополняет рейтинг
    avgScorePerRun: 2400
  },
  upgrades: {
    dmg:    { name: 'Мощность луча', baseCost: 800,  stepCost: 700, maxLvl: 6 },
    reload: { name: 'Перезарядка',   baseCost: 700,  stepCost: 600, maxLvl: 6 },
    fire:   { name: 'Скорострельность', baseCost: 900, stepCost: 750, maxLvl: 6 }
  },
  // Раздельные размеры UI для ПК и Смартфона (изменяются в Редакторе)
  ui: {
    desktop: { crosshair: 58, timer: 74, score: 52, ammoScale: 1.0, targetScale: 1.0 },
    mobile:  { crosshair: 54, timer: 58, score: 38, ammoScale: 0.9, targetScale: 0.92 }
  }
};

window.loadGameConfig = function() {
  try {
    const saved = JSON.parse(localStorage.getItem('neon_game_cfg') || 'null');
    if (saved) return Object.assign({}, window.DEFAULT_CONFIG, saved);
  } catch (e) {}
  return JSON.parse(JSON.stringify(window.DEFAULT_CONFIG));
};
