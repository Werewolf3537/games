window.DEFAULT_CONFIG = {
  "gameTitle": "SHOOTER",
  "gameDesc": "Сбивай духов в 2D или 3D, собирай часы и поставь рекорд!",
  "siteUrl": "https://games.wolf-studio.ru",
  "leaderboardUrl": "https://functions.yandexcloud.net/d4e8ct9do3ofenu2cg1p",
  "maxBot": {
    "botUsername": "se1000009182_1_bot",
    "gameId": "shooter"
  },
  "accentColor": "#00f5d4",
  "roundTime": 45,
  "assets": {
    "bgMode": "auto",
    "targetMode": "auto",
    "genStyle": "random",
    "bg3d": [],
    "bg2d": [],
    "targetsNormal": [],
    "targetsClock": [],
    "targetsZero": []
  },
  "maxAmmo": 9,
  "baseReloadMs": 2000,
  "baseLockMs": 175,
  "levels": [
    { "id": 1, "name": "Ур. 1: Переулок", "targetScore": 500, "baseHp": 1, "speedMult": 1, "zeroChance": 0.14 },
    { "id": 2, "name": "Ур. 2: Крыши", "targetScore": 850, "baseHp": 2, "speedMult": 1.22, "zeroChance": 0.18 },
    { "id": 3, "name": "Ур. 3: Рынок", "targetScore": 1300, "baseHp": 3, "speedMult": 1.38, "zeroChance": 0.21 },
    { "id": 4, "name": "Ур. 4: Храм", "targetScore": 1850, "baseHp": 4, "speedMult": 1.54, "zeroChance": 0.24 },
    { "id": 5, "name": "Ур. 5: Цитадель", "targetScore": 2500, "baseHp": 6, "speedMult": 1.72, "zeroChance": 0.27 }
  ],
  "difficulties": [
    { "id": 0, "title": "I. НЕОН", "color": "#2ea87e", "hpMult": 1, "speedMult": 1, "scoreMult": 1, "reqMult": 1 },
    { "id": 1, "title": "II. КОШМАР", "color": "#d97724", "hpMult": 3.8, "speedMult": 1.35, "scoreMult": 1.4, "reqMult": 2.3 },
    { "id": 2, "title": "III. АБСОЛЮТ", "color": "#c9364f", "hpMult": 9.5, "speedMult": 1.65, "scoreMult": 2.0, "reqMult": 4.5 }
  ],
  "bots": {
    "runsPerDay": 3,
    "list": [
      { "id": "bot_1", "name": "CyberHunter", "minScore": 450, "maxScore": 1100 }
    ]
  },
  "upgrades": {
    "dmg": { "name": "Мощность луча", "baseCost": 700, "stepCost": 850, "maxLvl": 10 },
    "reload": { "name": "Перезарядка", "baseCost": 600, "stepCost": 750, "maxLvl": 10 },
    "fire": { "name": "Скорострельность", "baseCost": 750, "stepCost": 900, "maxLvl": 10 }
  },
  "ui": {
    "desktop": {
      "crosshair": 58,
      "timer": 74,
      "score": 52,
      "ammoScale": 1,
      "targetScale": 1
    },
    "mobile": {
      "crosshair": 54,
      "timer": 58,
      "score": 38,
      "ammoScale": 0.9,
      "targetScale": 0.92
    }
  }
};

window.loadGameConfig = function() {
  try {
    const saved = JSON.parse(localStorage.getItem('neon_game_cfg') || 'null');
    if (saved) return Object.assign({}, window.DEFAULT_CONFIG, saved);
  } catch (e) {}
  return JSON.parse(JSON.stringify(window.DEFAULT_CONFIG));
};