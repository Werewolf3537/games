window.DEFAULT_CONFIG = {
  "gameTitle": "OFFICE RUSH",
  "gameDesc": "Разгоняй лентяев в офисе, лови кофе-брейки и переживи аврал!",
  "siteUrl": "https://games.wolf-studio.ru",
  "leaderboardUrl": "https://functions.yandexcloud.net/d4e8ct9do3ofenu2cg1p",
  "maxBot": {
    "botUsername": "se1000009182_1_bot",
    "gameId": "office",
    "shareText": "Я набрал {score} KPI в «{title}»! Сможешь пережить пятничный аврал и побить мой рекорд?"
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
  "baseLockMs": 265,
  "levels": [
    {
      "id": 1,
      "name": "Ур. 1: Опенспейс",
      "targetScore": 220,
      "baseHp": 1,
      "speedMult": 0.78,
      "zeroChance": 0.12
    },
    {
      "id": 2,
      "name": "Ур. 2: Кофе-пойнт",
      "targetScore": 340,
      "baseHp": 1,
      "speedMult": 0.81,
      "zeroChance": 0.14
    },
    {
      "id": 3,
      "name": "Ур. 3: Переговорка",
      "targetScore": 480,
      "baseHp": 2,
      "speedMult": 0.84,
      "zeroChance": 0.16
    },
    {
      "id": 4,
      "name": "Ур. 4: Бухгалтерия",
      "targetScore": 640,
      "baseHp": 2,
      "speedMult": 0.88,
      "zeroChance": 0.17
    },
    {
      "id": 5,
      "name": "Ур. 5: Кабинет Шефа",
      "targetScore": 820,
      "baseHp": 2,
      "speedMult": 0.91,
      "zeroChance": 0.18
    }
  ],
  "bots": {
    "runsPerDay": 5,
    "list": [
      {
        "id": "bot_1",
        "name": "СынМаминойПодруги",
        "minScore": 5000,
        "maxScore": 10000
      }
    ]
  },
  "upgrades": {
    "dmg": {
      "name": "Сила аргументов",
      "baseCost": 420,
      "stepCost": 520,
      "maxLvl": 10
    },
    "reload": {
      "name": "Скорость кофемашины",
      "baseCost": 360,
      "stepCost": 450,
      "maxLvl": 10
    },
    "fire": {
      "name": "Скорость печати",
      "baseCost": 450,
      "stepCost": 550,
      "maxLvl": 10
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
  },
  "difficulties": [
    {
      "id": 0,
      "title": "I. НЕОН",
      "color": "#2ea87e",
      "hpMult": 1,
      "speedMult": 1,
      "scoreMult": 1,
      "reqMult": 1
    },
    {
      "id": 1,
      "title": "II. КОШМАР",
      "color": "#d97724",
      "hpMult": 2.6,
      "speedMult": 1.22,
      "scoreMult": 1.45,
      "reqMult": 1.85
    },
    {
      "id": 2,
      "title": "III. АБСОЛЮТ",
      "color": "#c9364f",
      "hpMult": 5.5,
      "speedMult": 1.45,
      "scoreMult": 2,
      "reqMult": 3.1
    }
  ]
};

window.loadGameConfig = function() {
  try {
    const saved = JSON.parse(localStorage.getItem('office_game_cfg') || 'null');
    if (saved) return Object.assign({}, window.DEFAULT_CONFIG, saved);
  } catch (e) {}
  return JSON.parse(JSON.stringify(window.DEFAULT_CONFIG));
};
