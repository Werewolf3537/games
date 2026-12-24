window.DEFAULT_CONFIG = {
  "gameTitle": "SHOOTER",
  "gameDesc": "Сбивай духов в 2D или 3D, пройди 3 уровня сложности, поставь рекорд!",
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
  "maxAmmo": 8,
  "baseReloadMs": 2000,
  "baseLockMs": 130,
  "levels": [
    {
      "id": 1,
      "name": "Ур. 1: Переулок",
      "targetScore": 200,
      "baseHp": 1,
      "speedMult": 1,
      "zeroChance": 0.14
    },
    {
      "id": 2,
      "name": "Ур. 2: Крыши",
      "targetScore": 250,
      "baseHp": 1,
      "speedMult": 1.15,
      "zeroChance": 0.18
    },
    {
      "id": 3,
      "name": "Ур. 3: Рынок",
      "targetScore": 300,
      "baseHp": 2,
      "speedMult": 1.25,
      "zeroChance": 0.2
    },
    {
      "id": 4,
      "name": "Ур. 4: Храм",
      "targetScore": 350,
      "baseHp": 2,
      "speedMult": 1.38,
      "zeroChance": 0.22
    },
    {
      "id": 5,
      "name": "Ур. 5: Цитадель",
      "targetScore": 400,
      "baseHp": 3,
      "speedMult": 1.5,
      "zeroChance": 0.25
    }
  ],
  "difficulties": [
    {
      "id": 0,
      "title": "I. НЕОН",
      "hpMult": 1,
      "scoreMult": 1,
      "reqMult": 1
    },
    {
      "id": 1,
      "title": "II. КОШМАР",
      "hpMult": 2.5,
      "scoreMult": 2,
      "reqMult": 1.8
    },
    {
      "id": 2,
      "title": "III. АБСОЛЮТ",
      "hpMult": 5,
      "scoreMult": 3.5,
      "reqMult": 3
    }
  ],
  "bots": {
    "runsPerDay": 2,
    "list": [
      {
        "id": "bot_1",
        "name": "CyberHunter",
        "minScore": 1264,
        "maxScore": 4523
      }
    ]
  },
  "upgrades": {
    "dmg": {
      "name": "Мощность луча",
      "baseCost": 800,
      "stepCost": 700,
      "maxLvl": 6
    },
    "reload": {
      "name": "Перезарядка",
      "baseCost": 700,
      "stepCost": 600,
      "maxLvl": 6
    },
    "fire": {
      "name": "Скорострельность",
      "baseCost": 900,
      "stepCost": 750,
      "maxLvl": 6
    }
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