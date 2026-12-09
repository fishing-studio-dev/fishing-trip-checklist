// Tunable game data (M0 + M1 + M2 + M3).
// [仮設定] Every number here is a provisional game setting for the prototype,
// not a real-world value or a user-confirmed balance. Keep balance edits here.

export const SIM = {
  STEP: 0.1, // fixed simulation step in game seconds
  PING_EVERY_STEPS: 5, // sounder ping every 0.5 game s
  TRACK_EVERY_S: 10,
  MAX_STEPS_PER_ADVANCE: 4000,
};

export const TIME = {
  DEPART: 5 * 3600, // 05:00 departure
  WARN: 15 * 3600, // 15:00 return warning
  END: 16 * 3600, // 16:00 forced return (auto)
  // an evening trip for イカ釣り (集魚灯 fitted): out at 16:00, home by 23:00
  NIGHT: { DEPART: 16 * 3600, WARN: 22 * 3600, END: 23 * 3600 },
  // game seconds per real second, by situation. Changing scale never changes
  // results for the same elapsed game time (fixed-step simulation).
  // PLAN_R19 段1（C405）: a day at ×2 is about 20 minutes. 'troll' = trolling and laying a longline (the boat is under way while
  // fishing, so it keeps the old pace: faster was too quick to watch, C325); drifting methods run faster (the boat hardly moves).
  SCALE: { sail: 8, operate: 22, troll: 15, auto: 24 },
  // 速さの3段（ユーザー、2026-12-05）: ×1 = the real pace of SCALE, ×2 = the standard the game starts in, ×4 = fast.
  // (For a day the base ran at ×4 — PACE 4, C325 — but the boat then moved too fast to watch while trolling.)
  USER_MULT: [1, 2, 4],
  DEFAULT_MULT_IDX: 1, // the game starts at ×2
};

// The sea of the game: the coastal grounds (y < 3000) and, further out, 沖の瀬
// (M5). Small boats are limited to the coastal zone (BOATS[].range).
// 海域（第4期: 24km×36km）: x runs from X0 (west, negative) to X0 + W; the
// first sea (x 0〜3000, y 0〜4600) keeps its coordinates in the south middle.
export const AREA = { X0: -10500, W: 24000, H: 36000 };

export const PORT = {
  name: '港',
  dock: { x: 1500, y: 85 },
  entrance: { x: 1500, y: 260 },
  approachRadius: 320, // within this distance the "入港" command is offered
};

// ---- Species (game settings, not biological facts) ----
// マアジ（本作設定）: by day the school stays close to the bottom around reefs and
// slopes, rises higher off the bottom in the early morning, and feeds better
// when the tide is moving. These are prototype assumptions for one species only.
export const SPECIES = {
  aji: {
    id: 'aji',
    name: 'マアジ',
    sizes: {
      s: { label: '小アジ', kg: 0.12, pricePerKg: 240 },
      m: { label: '中アジ', kg: 0.25, pricePerKg: 420 },
      l: { label: '大アジ', kg: 0.45, pricePerKg: 600 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'bottom',
    unit: '尾',
  },
  // サワラ（本作設定）: roams in loose schools in the upper/middle layer over
  // open water and slopes, arrives in waves (回遊) when the water is warm
  // enough, feeds best in the morning. Prototype assumptions only.
  sawara: {
    id: 'sawara',
    name: 'サワラ',
    sizes: {
      s: { label: 'サゴシ', kg: 1.0, pricePerKg: 440 },
      m: { label: 'サワラ', kg: 2.5, pricePerKg: 720 },
      l: { label: '大サワラ', kg: 4.5, pricePerKg: 960 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'pelagic',
    unit: '本',
    arriveTemp: 15.3, // ℃: in spring the waves come in once the water warms past this (本作設定)
  },
  // マダイ（本作設定）: scattered thinly over the bottom of the deeper flats and
  // slope edges (30-60 m), hugging the bottom; stays in an area for many days;
  // feeds when the tide moves, best in the morning and evening. Too sparse to
  // fish well by drifting one rig — a longline laid across where they spread
  // covers the ground. Prototype assumptions only.
  madai: {
    id: 'madai',
    name: 'マダイ',
    sizes: {
      s: { label: '小ダイ', kg: 0.5, pricePerKg: 420 },
      m: { label: 'マダイ', kg: 1.3, pricePerKg: 600 },
      l: { label: '大ダイ', kg: 3.0, pricePerKg: 780 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'bottom',
    unit: '枚',
  },
  // 根魚（本作設定）: live tight on hard structures — 漁礁, こぼれ瀬, 大きな根 and
  // the rocky tops of the reefs — right on the bottom, and stay there (居着き).
  // A structure holds only a few; they are fished pinpoint, over the structure.
  kasago: {
    id: 'kasago',
    name: 'カサゴ',
    sizes: {
      s: { label: '小カサゴ', kg: 0.15, pricePerKg: 600 },
      m: { label: 'カサゴ', kg: 0.25, pricePerKg: 840 },
      l: { label: '大カサゴ', kg: 0.4, pricePerKg: 1080 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'reef',
    unit: '尾',
    group: 'negyo',
  },
  kijihata: {
    id: 'kijihata',
    name: 'キジハタ',
    sizes: {
      s: { label: '小キジハタ', kg: 0.4, pricePerKg: 1200 },
      m: { label: 'キジハタ', kg: 0.8, pricePerKg: 1680 },
      l: { label: '大キジハタ', kg: 1.4, pricePerKg: 2100 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'reef',
    unit: '尾',
    group: 'negyo',
  },
  // ベイト（本作設定）: dense schools of small fish in the upper layer over open
  // water. Nobody here fishes them; they show on the sounder and sonar, and the
  // 青物 follow them.
  iwashi: {
    id: 'iwashi',
    name: 'イワシ（ベイト）',
    sizes: {
      s: { label: 'イワシ', kg: 0.01, pricePerKg: 0 },
      m: { label: 'イワシ', kg: 0.012, pricePerKg: 0 },
      l: { label: 'イワシ', kg: 0.015, pricePerKg: 0 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'pelagic',
    unit: '尾',
    bait: true,
  },
  // イカ（本作設定）: by day near the bottom of the deeper water, at dusk they rise
  // and at night they come up under a lit boat (集魚灯). ケンサキイカ in the
  // warmer water, ヤリイカ in the cooler.
  kensaki: {
    id: 'kensaki',
    name: 'ケンサキイカ',
    sizes: {
      s: { label: '小ケンサキ', kg: 0.1, pricePerKg: 800 },
      m: { label: 'ケンサキイカ', kg: 0.18, pricePerKg: 1120 },
      l: { label: '大ケンサキ', kg: 0.3, pricePerKg: 1440 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'squid',
    unit: '杯',
    group: 'ika',
  },
  yari: {
    id: 'yari',
    name: 'ヤリイカ',
    sizes: {
      s: { label: '小ヤリイカ', kg: 0.08, pricePerKg: 640 },
      m: { label: 'ヤリイカ', kg: 0.15, pricePerKg: 960 },
      l: { label: '大ヤリイカ', kg: 0.25, pricePerKg: 1200 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'squid',
    unit: '杯',
    group: 'ika',
  },
  // 青物（本作設定）: big, fast fish that roam around reefs and pinnacles and
  // under bait schools, in mid water. ブリ in the cooler water, ヒラマサ in the
  // warmer. Taken with a live アジ (泳がせ釣り).
  buri: {
    id: 'buri',
    name: 'ブリ',
    sizes: {
      s: { label: 'ハマチ', kg: 2.5, pricePerKg: 480 },
      m: { label: 'メジロ', kg: 5.0, pricePerKg: 640 },
      l: { label: 'ブリ', kg: 9.0, pricePerKg: 800 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'roam',
    unit: '本',
    group: 'aomono',
  },
  hiramasa: {
    id: 'hiramasa',
    name: 'ヒラマサ',
    sizes: {
      s: { label: '小ヒラマサ', kg: 3.0, pricePerKg: 880 },
      m: { label: 'ヒラマサ', kg: 6.0, pricePerKg: 1200 },
      l: { label: '大ヒラマサ', kg: 10.0, pricePerKg: 1520 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'roam',
    unit: '本',
    group: 'aomono',
  },
  ara: {
    id: 'ara',
    name: 'アラ',
    sizes: {
      s: { label: '小アラ', kg: 1.5, pricePerKg: 1560 },
      m: { label: 'アラ', kg: 3.5, pricePerKg: 2040 },
      l: { label: '大アラ', kg: 7.0, pricePerKg: 2520 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'reef',
    unit: '尾',
    group: 'negyo',
  },
  // クエ（本作設定・第3期）: the big grouper of the rocks — rare and solitary, in
  // the holes of the big pinnacles and reefs, out to feed at dusk and in the
  // night. Comes up out of the rocks for a live アジ (泳がせ); on a light 根魚
  // rig it often dives back into the rocks and breaks the line (bolt).
  // (In Kyushu クエ is also called アラ; the アラ of this game is the other fish.)
  kue: {
    id: 'kue',
    name: 'クエ',
    sizes: {
      s: { label: '小クエ', kg: 3, pricePerKg: 2700 },
      m: { label: 'クエ', kg: 8, pricePerKg: 3600 },
      l: { label: '大クエ', kg: 18, pricePerKg: 4500 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'reef',
    unit: '尾',
    group: 'negyo',
    offBottom: 1.0,
    sigmaZ: 4, // m: rushes up out of its hole at a bait above it
    bolt: 0.55, // chance a hooked クエ dives into the rocks and breaks a 根魚 rig (half on the stronger 泳がせ gear)
  },
  // ---- 第2期の魚種（本作設定・玄界灘の旬を手本にした仮設定） ----
  // イサキ: schools stand up over the tops of high reefs and pinnacles in
  // tidal water; 梅雨イサキ (May–July) feed hard before spawning.
  isaki: {
    id: 'isaki',
    name: 'イサキ',
    sizes: {
      s: { label: '小イサキ', kg: 0.25, pricePerKg: 420 },
      m: { label: 'イサキ', kg: 0.45, pricePerKg: 600 },
      l: { label: '大イサキ', kg: 0.75, pricePerKg: 840 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'bottom',
    unit: '尾',
  },
  // マサバ: big, dense schools in mid water over the open flats in autumn and
  // winter, moving fast; they grab any bait (cheap, and they get in the way).
  masaba: {
    id: 'masaba',
    name: 'マサバ',
    sizes: {
      s: { label: '小サバ', kg: 0.25, pricePerKg: 90 },
      m: { label: 'サバ', kg: 0.45, pricePerKg: 150 },
      l: { label: '大サバ', kg: 0.8, pricePerKg: 270 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'midwater',
    unit: '尾',
  },
  // オオモンハタ: a grouper that swims a little above the rocks, chasing small fish.
  oomonhata: {
    id: 'oomonhata',
    name: 'オオモンハタ',
    sizes: {
      s: { label: '小オオモンハタ', kg: 0.4, pricePerKg: 720 },
      m: { label: 'オオモンハタ', kg: 0.8, pricePerKg: 1020 },
      l: { label: '大オオモンハタ', kg: 1.5, pricePerKg: 1320 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'reef',
    unit: '尾',
    group: 'negyo',
    offBottom: 2.2, // m: holds higher off the rocks than the other 根魚
  },
  // アカハタ: a small red grouper of the shallow rocks (10–30 m), in warm water.
  akahata: {
    id: 'akahata',
    name: 'アカハタ',
    sizes: {
      s: { label: '小アカハタ', kg: 0.3, pricePerKg: 720 },
      m: { label: 'アカハタ', kg: 0.6, pricePerKg: 1020 },
      l: { label: '大アカハタ', kg: 1.0, pricePerKg: 1320 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'reef',
    unit: '尾',
    group: 'negyo',
    maxDepth: 32, // only on the shallow structures
  },
  // アマダイ: live in burrows in the sandy mud of the flats, so the sounder
  // never shows them; taken on the longline. アカアマダイ on the deeper mud,
  // シロアマダイ on shallower sand — rare and dear.
  akaamadai: {
    id: 'akaamadai',
    name: 'アカアマダイ',
    sizes: {
      s: { label: '小アカアマダイ', kg: 0.3, pricePerKg: 1080 },
      m: { label: 'アカアマダイ', kg: 0.6, pricePerKg: 1680 },
      l: { label: '大アカアマダイ', kg: 1.0, pricePerKg: 2280 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'burrow',
    unit: '尾',
  },
  shiroamadai: {
    id: 'shiroamadai',
    name: 'シロアマダイ',
    sizes: {
      s: { label: '小シロアマダイ', kg: 0.6, pricePerKg: 2100 },
      m: { label: 'シロアマダイ', kg: 1.2, pricePerKg: 3300 },
      l: { label: '大シロアマダイ', kg: 2.0, pricePerKg: 4500 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'burrow',
    unit: '尾',
  },
  // シイラ: summer fish of the surface, along tide lines (潮目) and drifting weed.
  shiira: {
    id: 'shiira',
    name: 'シイラ',
    sizes: {
      s: { label: 'ペンペン', kg: 1.5, pricePerKg: 200 },
      m: { label: 'シイラ', kg: 4.0, pricePerKg: 280 },
      l: { label: '大シイラ', kg: 9.0, pricePerKg: 360 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'pelagic',
    unit: '本',
    surface: true, // keeps to the top few metres
  },
  // ヨコワ（クロマグロの若魚）: fast schools of the upper layer in autumn and winter.
  yokowa: {
    id: 'yokowa',
    name: 'ヨコワ',
    sizes: {
      s: { label: '小ヨコワ', kg: 2.0, pricePerKg: 800 },
      m: { label: 'ヨコワ', kg: 4.5, pricePerKg: 1120 },
      l: { label: '大ヨコワ', kg: 8.0, pricePerKg: 1440 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'pelagic',
    unit: '本',
  },
  // カンパチ: a summer–autumn 青物 that stays lower than ヒラマサ, close around the 根.
  kanpachi: {
    id: 'kanpachi',
    name: 'カンパチ',
    sizes: {
      s: { label: 'ショゴ', kg: 2.0, pricePerKg: 640 },
      m: { label: 'カンパチ', kg: 5.0, pricePerKg: 1040 },
      l: { label: '大カンパチ', kg: 10.0, pricePerKg: 1360 },
    },
    sizeOrder: ['s', 'm', 'l'],
    habit: 'roam',
    unit: '本',
    group: 'aomono',
  },
};

// ---- 季節（本作設定） ----
// How plentiful each fish is through the year: one value per month, April to
// March (1 = the height of its season, 0 = not here). Shaped after what is
// generally said of the 玄界灘 (e.g. 梅雨イサキ May–July, 寒ブリ in winter,
// ヒラマサ at their best in late winter and spring with May–June off, ケンサキイカ
// in early summer to autumn, ヤリイカ in winter and spring). Game settings.
// `warm`: how a warmer (+) or colder (−) year than usual changes the numbers,
// per ℃ of difference (暖冬の寒ブリは薄い).
export const SEASONALITY = {
  aji: { months: [0.8, 0.9, 1.0, 1.0, 0.9, 0.85, 0.85, 0.8, 0.7, 0.55, 0.5, 0.6], warm: 0.05 },
  isaki: { months: [0.25, 0.75, 1.0, 0.9, 0.6, 0.45, 0.35, 0.25, 0.15, 0.1, 0.1, 0.15], warm: 0.1 },
  masaba: { months: [0.35, 0.25, 0.15, 0.1, 0.1, 0.25, 0.6, 0.9, 1.0, 0.95, 0.8, 0.55], warm: -0.1 },
  sawara: { months: [0.8, 0.6, 0.15, 0, 0, 0.15, 0.55, 0.85, 1.0, 0.9, 0.6, 0.45], warm: 0 },
  shiira: { months: [0, 0.05, 0.35, 0.85, 1.0, 0.9, 0.45, 0.1, 0, 0, 0, 0], warm: 0.25 },
  yokowa: { months: [0, 0, 0, 0, 0, 0.1, 0.5, 0.85, 1.0, 0.8, 0.4, 0.1], warm: 0.1 },
  madai: { months: [1.0, 0.9, 0.6, 0.5, 0.5, 0.6, 0.85, 0.9, 0.75, 0.6, 0.55, 0.8], warm: 0 },
  akaamadai: { months: [0.6, 0.55, 0.5, 0.45, 0.45, 0.55, 0.85, 1.0, 1.0, 0.95, 0.85, 0.7], warm: 0 },
  shiroamadai: { months: [0.4, 0.4, 0.35, 0.35, 0.35, 0.45, 0.75, 0.9, 1.0, 0.9, 0.7, 0.5], warm: 0 },
  kasago: { months: [0.9, 0.9, 0.85, 0.75, 0.7, 0.75, 0.85, 0.95, 1.0, 1.0, 1.0, 0.95], warm: 0 },
  kijihata: { months: [0.45, 0.7, 0.95, 1.0, 1.0, 0.95, 0.75, 0.5, 0.3, 0.2, 0.2, 0.3], warm: 0.1 },
  oomonhata: { months: [0.3, 0.4, 0.55, 0.8, 1.0, 1.0, 0.9, 0.7, 0.45, 0.25, 0.2, 0.25], warm: 0.1 },
  akahata: { months: [0.35, 0.55, 0.85, 1.0, 1.0, 0.9, 0.7, 0.45, 0.25, 0.15, 0.15, 0.2], warm: 0.15 },
  ara: { months: [0.7, 0.65, 0.6, 0.55, 0.55, 0.6, 0.7, 0.8, 0.9, 1.0, 1.0, 0.85], warm: 0 },
  kue: { months: [0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1.0, 1.0, 1.0, 0.95, 0.8, 0.75], warm: 0 },
  buri: { months: [0.45, 0.25, 0.1, 0.05, 0.05, 0.15, 0.45, 0.7, 0.95, 1.0, 0.95, 0.7], warm: -0.25 },
  hiramasa: { months: [0.85, 0.25, 0.15, 0.45, 0.5, 0.55, 0.6, 0.7, 0.8, 0.9, 0.95, 1.0], warm: 0 },
  kanpachi: { months: [0.15, 0.25, 0.45, 0.75, 0.95, 1.0, 0.9, 0.6, 0.3, 0.1, 0.05, 0.1], warm: 0.2 },
  kensaki: { months: [0.15, 0.55, 0.9, 1.0, 1.0, 0.9, 0.7, 0.35, 0.1, 0, 0, 0.05], warm: 0.15 },
  yari: { months: [0.6, 0.3, 0.05, 0, 0, 0, 0.05, 0.25, 0.6, 0.9, 1.0, 0.9], warm: -0.15 },
  iwashi: { months: [0.9, 0.8, 0.7, 0.6, 0.6, 0.7, 0.85, 0.9, 0.8, 0.7, 0.65, 0.8], warm: 0 },
};
// ---- 食い（本作設定） ----
// How each fish feeds (the common wisdom of anglers and fishers, simplified):
//   tide: [潮止まり, 動き始め, 効いている, 緩み始め] — a multiplier for each phase
//         of the tidal stream (e.g. アジ hardly bite at slack water and come on
//         as the stream starts; 根魚 are easiest when it eases or stops).
//   fast: multiplier once the stream runs very hard (over about 0.3 m/s) —
//         the rig cannot keep the bottom (マダイ, 根魚).
//   dawn / dusk: extra at the low-light windows (まずめ) around sunrise and sunset.
//   day / night: baseline in daylight and in the dark.
//   temp: the comfortable water [low, high] ℃; outside it they slow down.
// Nature does not always follow the rule: on some days a school feeds against
// it (see MOODS). Game settings, not biological facts.
export const FEEDING = {
  aji: { tide: [0.2, 1.45, 1.1, 0.75], fast: 1, dawn: 0.45, dusk: 0.3, day: 1, night: 0.3, temp: [15, 26] },
  isaki: { tide: [0.35, 1.3, 1.15, 0.8], fast: 0.9, dawn: 0.7, dusk: 0.6, day: 0.8, night: 0.6, temp: [16, 26] },
  masaba: { tide: [0.7, 1.15, 1.1, 0.95], fast: 1, dawn: 0.4, dusk: 0.4, day: 1, night: 0.4, temp: [13, 24] },
  madai: { tide: [0.3, 1.5, 1.0, 1.35], fast: 0.7, dawn: 0.35, dusk: 0.3, day: 1, night: 0.4, temp: [14, 26] },
  akaamadai: { tide: [0.8, 1.1, 1.0, 1.0], fast: 0.9, dawn: 0.3, dusk: 0.15, day: 1, night: 0.3, temp: [13, 24] },
  shiroamadai: { tide: [0.8, 1.1, 1.0, 1.0], fast: 0.9, dawn: 0.3, dusk: 0.15, day: 1, night: 0.3, temp: [13, 24] },
  kasago: { tide: [1.25, 1.0, 0.75, 1.2], fast: 0.6, dawn: 0.45, dusk: 0.45, day: 1, night: 0.8, temp: [13, 25] },
  kijihata: { tide: [1.2, 1.05, 0.8, 1.2], fast: 0.6, dawn: 0.45, dusk: 0.5, day: 1, night: 0.6, temp: [18, 28] },
  akahata: { tide: [1.2, 1.05, 0.8, 1.2], fast: 0.6, dawn: 0.4, dusk: 0.45, day: 1, night: 0.5, temp: [19, 28] },
  oomonhata: { tide: [0.8, 1.25, 1.1, 1.0], fast: 0.75, dawn: 0.5, dusk: 0.5, day: 1, night: 0.5, temp: [17, 28] },
  ara: { tide: [0.6, 1.2, 1.15, 0.9], fast: 0.8, dawn: 0.4, dusk: 0.4, day: 1, night: 0.6, temp: [13, 26] },
  kue: { tide: [0.7, 1.15, 1.0, 1.05], fast: 0.7, dawn: 1.1, dusk: 1.7, day: 0.45, night: 1.4, temp: [15, 28] }, // クエ: out of the rocks at dusk and night
  buri: { tide: [0.2, 1.5, 1.25, 0.6], fast: 1, dawn: 0.7, dusk: 0.55, day: 1, night: 0.2, temp: [13, 22] },
  hiramasa: { tide: [0.2, 1.5, 1.25, 0.6], fast: 1, dawn: 0.7, dusk: 0.55, day: 1, night: 0.2, temp: [14, 25] },
  kanpachi: { tide: [0.25, 1.45, 1.2, 0.65], fast: 1, dawn: 0.6, dusk: 0.55, day: 1, night: 0.2, temp: [19, 28] },
  sawara: { tide: [0.45, 1.25, 1.1, 0.8], fast: 1, dawn: 0.7, dusk: 0.4, day: 0.9, night: 0.2, temp: [14, 24] },
  shiira: { tide: [0.8, 1.1, 1.05, 0.95], fast: 1, dawn: 0.3, dusk: 0.2, day: 1, night: 0.2, temp: [22, 30] },
  yokowa: { tide: [0.4, 1.35, 1.15, 0.75], fast: 1, dawn: 0.6, dusk: 0.4, day: 1, night: 0.2, temp: [14, 24] },
  kensaki: { tide: [1.0, 1.1, 0.85, 1.05], fast: 0.6, dawn: 0, dusk: 0.3, day: 0.35, night: 1.2, temp: [17, 28] },
  yari: { tide: [1.0, 1.1, 0.85, 1.05], fast: 0.6, dawn: 0, dusk: 0.3, day: 0.35, night: 1.2, temp: [12, 19] },
  iwashi: { tide: [1, 1, 1, 1], fast: 1, dawn: 0, dusk: 0, day: 1, night: 1, temp: [10, 30] },
};
// A school's mood for the day (本作設定): most days follow the rule above; on
// some the school feeds against it (潮止まりに食う・潮が動いても食わない), is off
// its food all day (反応はあるのに食わない), or feeds madly.
export const MOODS = [
  { id: 'usual', p: 0.72, k: 1 },
  { id: 'contrary', p: 0.12, k: 1 }, // the tide rule turned round
  { id: 'dull', p: 0.1, k: 0.4 }, // shows on the sounder, hardly bites
  { id: 'hot', p: 0.06, k: 1.35 }, // bites whatever the tide
];

// 反応の形と食い（本作設定）: a school on the feed stands up off the bottom and loosens; a sulking one presses to the bottom
// in a tight flat mat. `off`: multiplies the height off the bottom; `z`: the vertical spread; `h`: the horizontal spread;
// `frac`: multiplies the depth of mid-water fish (青物…: on the feed they come up after the bait). 根魚 and アマダイ keep their shape.
export const MOOD_SHAPE = {
  usual: { off: 1, z: 1, h: 1, frac: 1 },
  contrary: { off: 1, z: 1, h: 1, frac: 1 },
  hot: { off: 2.4, z: 1.5, h: 1.15, frac: 0.8 },
  dull: { off: 0.4, z: 0.65, h: 0.8, frac: 1.12 },
};
// 沖の群れの気分（本作設定）: out at sea (w ≥ 0.5: 4 km → 9 km from the port and beyond) the days are more often all or nothing
export const MOODS_FAR = [
  { id: 'usual', p: 0.41, k: 1 },
  { id: 'contrary', p: 0.12, k: 1 },
  { id: 'dull', p: 0.22, k: 0.3 },
  { id: 'hot', p: 0.25, k: 2.0 },
];

// ---- 魚探の映り方（本作設定） ----
// How each fish shows on the sounder, shaped after what anglers and sounder
// makers describe (docs/REQUIREMENTS_R2.md §5.1):
//   school: a cloud / band of many small targets (アジ・イサキ・サバ・イワシ・イカ);
//           根魚 sit on the rocks and melt into the bottom line.
//   single: big fish seen one by one — each draws an arch (「へ」の字) as the
//           boat passes over it (far at the edge of the beam, nearest straight
//           below); a fish that stays under a drifting boat draws a long line.
//   none:   never seen (アマダイ in their burrows).
// ts: how strongly one fish returns the sound (target strength, relative).
// サバ have no swim bladder and squid none at all: weak echoes for their numbers.
// 水そのものの映り（第4期・本作設定）: strengths of what the sounder shows with no fish at all (0〜1).
export const ECHO_WATER = {
  dsl: 0.18, // the plankton layer (深海散乱層): deep by day (about 70% of the depth, at most 70 m), 18 m at night
  thermocline: 0.1, // 水温躍層: a thin line at about 22 m in summer, 30 m in autumn
  doubleBottom: 0.25, // 二重反射: in water under 30 m the bottom shows again at twice the depth
  bubbles: 0.45, // 泡: in rough weather the surface clutter reaches down to 7 m
};

export const ECHO = {
  aji: { kind: 'school', ts: 1 },
  isaki: { kind: 'school', ts: 1 },
  masaba: { kind: 'school', ts: 0.5 },
  iwashi: { kind: 'school', ts: 0.8, bait: true },
  kensaki: { kind: 'school', ts: 0.3 },
  yari: { kind: 'school', ts: 0.3 },
  kasago: { kind: 'school', ts: 0.3 },
  kijihata: { kind: 'school', ts: 0.3 },
  akahata: { kind: 'school', ts: 0.3 },
  madai: { kind: 'single', ts: 1.0, size: 0.45 },
  ara: { kind: 'single', ts: 1.3, size: 0.6 },
  kue: { kind: 'single', ts: 1.9, size: 0.8 },
  oomonhata: { kind: 'single', ts: 0.9, size: 0.45 },
  buri: { kind: 'single', ts: 1.6, size: 0.7, fast: true },
  hiramasa: { kind: 'single', ts: 1.6, size: 0.7, fast: true },
  kanpachi: { kind: 'single', ts: 1.5, size: 0.7, fast: true },
  sawara: { kind: 'single', ts: 1.1, size: 0.55, fast: true },
  yokowa: { kind: 'single', ts: 1.3, size: 0.6, fast: true },
  shiira: { kind: 'single', ts: 1.2, size: 0.6, fast: true },
  akaamadai: { kind: 'none', ts: 0 },
  shiroamadai: { kind: 'none', ts: 0 },
};

// The share of large fish follows the season for some (秋はハマチ・メジロ、冬はブリ).
export const SIZE_SEASON = {
  buri: [0.7, 0.6, 0.5, 0.5, 0.5, 0.5, 0.6, 0.8, 1.1, 1.3, 1.3, 1.0],
};


// ベイトの形（第4期・本作設定）: how a bait school stands in the water — see baitShapeAt.
// sabiki: how readily the sabiki of 落とし込み hooks the bait; predator: how hard the 青物 under it feed.
// A column rising from the bottom is the shape that fishes best (the big fish wait at its foot).
export const BAIT_SHAPES = {
  column: { sabiki: 1.6, predator: 1.4, label: '底から立ち上がる柱' },
  pressed: { sabiki: 1.2, predator: 1.2, label: '底に押し付けられた帯' },
  cloud: { sabiki: 1.0, predator: 1.0, label: '中層の塊' },
  band: { sabiki: 0.8, predator: 0.6, label: '表層の帯' },
  scatter: { sabiki: 0.4, predator: 0.5, label: '散ったベイト' },
};

// ---- Fishing methods ----
export const METHODS = {
  handline: {
    id: 'handline',
    machineOk: true, // the bow machines (自動釣り機) work this rig
    name: '一本釣り',
    detail: '胴突き仕掛け（3本針）を魚探の反応のタナに合わせ、掛かったら回収する流し釣り。アジのほか、瀬の上のイサキ、中層のサバも掛かる',
    target: 'aji',
    targets: ['aji', 'isaki', 'masaba'], // whatever stands at the tana: アジ, イサキ over the reef tops, サバ in mid water
    hooks: 3,
    hookSpacing: 1.5, // m between hooks above the sinker
    biteRateMax: 0.067, // bites / s / hook at saturation, × activity^actPow (PLAN_R20 段1, C410: was 0.1 × activity)
    actPow: 2, // 時合: at activity 1.5 the bite is as before (0.15); a dull hour (0.6) bites 4 tenths of before
    densityHalf: 0.004, // fish / m^3 for half-saturation
    oiWait: 10, // s waited after the first bite for more bites (追い食い)
    retuneAfter: 30, // s without bites before the tana is re-read from the sounder
    defaultOffBottom: 1.5, // m: tana used when the sounder shows no fish echo
    echoThreshold: 0.3,
    maxStartSpeed: 0.6, // m/s: boat must be (almost) stopped to start
    gearType: 'reel',
    drift: true, // fished from the drifting boat
    goodRate: 25, // fish per hour regarded as 好調 in the logbook (目安)
  },
  // 泳がせ釣り（本作設定）: a live アジ caught earlier on the handline is hooked
  // and let swim at the bait layer (or a few metres off the bottom) around a
  // reef or under bait. A tired bait is changed after a while. A hooked 青物 is
  // fought (hands busy) before it is wound up. Each bait takes one アジ from the
  // hold — without アジ there is nothing to fish with.
  oyogase: {
    id: 'oyogase',
    name: '泳がせ釣り',
    detail: '一本釣りで釣った活きアジを針に付けて泳がせ、根や瀬の周り・ベイトの下を回る青物（ブリ・ヒラマサ・カンパチ）を狙う。エサのアジは魚倉から使う',
    target: 'buri',
    targets: ['buri', 'hiramasa', 'kanpachi', 'kue'],
    hooks: 1,
    hookSpacing: 0,
    liveBait: 'aji', // one fish from the hold per bait
    baitLife: 600, // s: a live bait that has not been taken is changed for a fresh one
    biteRateMax: 0.015, // a live bait is found from far off: big fish, thin in the water
    densityHalf: 0.00005,
    oiWait: 0,
    retuneAfter: 120,
    defaultOffBottom: 6,
    defaultFrac: 0.65, // with no echo the bait swims in mid water (65% of the depth), where 青物 roam
    echoThreshold: 0.3,
    fight: true, // a big fish is played before it can be wound up
    maxStartSpeed: 0.6,
    gearType: 'reel',
    drift: true,
    goodRate: 2,
  },
  // イカ釣り（本作設定）: in the evening the lamps are lit and the boat drifts;
  // squid from the water around are drawn in under the light over time (they
  // are taken from their school as they come, so nothing is created). Jigs
  // (イカ角) on each reel are worked at the squid's layer automatically.
  ika: {
    id: 'ika',
    machineOk: true, // automatic squid jigging machines
    name: 'イカ釣り',
    detail: '集魚灯を点けて船の下にイカを寄せ、イカ角（擬似餌）を並べた仕掛けをシャクって釣る。夕方から夜の漁（集魚灯が要る）',
    target: 'kensaki',
    targets: ['kensaki', 'yari'],
    hooks: 5,
    hookSpacing: 1.2,
    biteRateMax: 0.008, // PLAN_R20 段1（C410）: a usual night fills a small boat's hold 3–7 tenths (was 0.035: full every night)
    densityHalf: 0.003,
    oiWait: 20,
    retuneAfter: 60,
    defaultOffBottom: 0,
    defaultFrac: 0.4, // with no echo the jigs work at 40% of the depth (the squid's night layer)
    echoThreshold: 0.3,
    lights: true,
    gatherRate: 0.000015, // squid drawn in per squid in the area per second under full darkness (PLAN_R20 段1, was 0.00006)
    gatherReach: 250, // m added to a school's spread: how far the light reaches (when the lamp gives no reach)
    maxStartSpeed: 0.6,
    gearType: 'lights',
    drift: true,
    goodRate: 20,
  },
  // 根魚釣り（本作設定）: a short two-hook rig with the sinker kept just off the
  // bottom (底を切る) right over a structure. The rig follows the bottom by
  // itself; a fish is wound up at once before it dives into the rocks. Over
  // rock the rig sometimes snags (根掛かり): the line is cut and re-rigged —
  // time lost, less often with skill. Fished by drifting across the pinpoint.
  negyo: {
    id: 'negyo',
    name: '根魚釣り',
    detail: '2本針の短い仕掛けを、オモリが底から少し上になるように保ち、根・漁礁の真上を流して根魚（カサゴ・キジハタ・アカハタ・オオモンハタ・アラ）を狙う',
    target: 'kasago',
    targets: ['kasago', 'kijihata', 'ara', 'oomonhata', 'akahata', 'kue'],
    hooks: 2,
    hookSpacing: 0.6,
    firstHook: 0.4, // m above the sinker for the lowest hook
    bottomMode: true, // the sinker follows the bottom (0.3 m off)
    bottomLift: 0.3,
    biteRateMax: 0.03,
    densityHalf: 0.002,
    oiWait: 2, // wound up almost at once (no waiting for more bites)
    retuneAfter: Infinity,
    defaultOffBottom: 0.3,
    echoThreshold: 0.3,
    snagRate: 0.0035, // snags / s on hard bottom at level 1 (fewer with skill)
    maxStartSpeed: 0.6,
    gearType: 'reel',
    drift: true,
    goodRate: 8,
  },
  // ジギング（本作設定）: a metal jig is dropped to the bottom and jerked up
  // 15–20 m (or up into the echo above it), then dropped again — all
  // automatic. No live bait is needed; it takes 青物 under the bait and round
  // the reefs, and what sits near the bottom (マダイ・根の大物), with サバ in the
  // way. A jig that snags on rock is lost (bought again at settlement).
  jigging: {
    id: 'jigging',
    name: 'ジギング',
    detail: 'メタルジグを底まで落とし、15〜20m（魚探の反応があればその上まで）しゃくり上げてはまた落とす。活きエサは要らない。青物・サワラ・ヨコワ、底近くのマダイや根の大物が掛かる。サバも食ってくる。根掛かりするとジグを失う',
    target: 'buri',
    targets: ['buri', 'hiramasa', 'kanpachi', 'sawara', 'yokowa', 'madai', 'oomonhata', 'ara', 'kue', 'masaba'],
    // how readily each fish takes a jig (relative): サバ swarm it, マダイ and 根魚 take it near the bottom
    appeal: { buri: 1, hiramasa: 1, kanpachi: 1, sawara: 0.8, yokowa: 0.7, madai: 0.5, oomonhata: 0.6, ara: 0.5, kue: 0.25, masaba: 0.15 },
    hooks: 1,
    hookSpacing: 0,
    firstHook: 0,
    jig: true,
    sweep: 18, // m jerked up from the bottom each time
    jerkSpeed: 0.9, // m/s while jerking up (a fraction of the winding speed)
    snagPerTouch: 0.035, // chance a jig touching rock snags (Lv1; less with skill)
    biteRateMax: 0.012,
    densityHalf: 0.00005,
    oiWait: 0,
    retuneAfter: 90,
    defaultOffBottom: 1,
    echoThreshold: 0.3,
    fight: true,
    maxStartSpeed: 0.6,
    gearType: 'rod',
    drift: true,
    goodRate: 2,
  },
  troll: {
    id: 'troll',
    name: '曳縄',
    detail: '潜行板付きの仕掛け（曳縄具 TR-1 は2本、TR-2 は4本）を船尾から流し、決めた航路を走りながら掛かった魚を取り込む',
    target: 'sawara',
    targets: ['sawara', 'shiira', 'yokowa'],
    gearType: 'troll',
    biteRateMax: 0.05, // strikes / s / lure at saturation (before activity)
    densityHalf: 0.0001,
    minTowSpeed: 1.2, // m/s: below this the lures don't work
    haulBoatSpeed: 1.5, // m/s: the boat eases off while a fish is hauled
    goodRate: 4,
  },
  longline: {
    id: 'longline',
    name: '延縄',
    detail: '餌を付けた針を並べた長い縄を海底に沿って張り（投縄）、浸けておいて、あとで揚げる（揚げ縄）。浸けている間は他の漁ができる',
    target: 'madai',
    targets: ['madai', 'akaamadai', 'shiroamadai'],
    gearType: 'longline',
    biteRateMax: 0.00015, // bites / s / baited hook at saturation (before activity and bait)
    densityHalf: 0.0001, // fish / m^3
    baitLife: 2400, // s: bait on a hook fades with soak time (exp(-t / baitLife))
    soakEvery: 10, // s: hooks on the bottom are evaluated on this fixed game-time cadence
    hookAboveBottom: 0.8, // m
    minDepth: 12, // m: shallower than this the line can't be laid
    nearBuoy: 70, // m: the boat must be this close to an end buoy to start hauling
    goodRate: 5, // fish per hour of the whole set-soak-haul cycle regarded as 好調
  },
  // 落とし込み（第3期後半・玄界灘の釣り方に沿う）: the sabiki is dropped into the
  // bait school (イワシ・アジ・サバ) until bait hang on its hooks, then taken down
  // as it is to the bottom, where the big fish (青物・ハタ・マダイ・クエ) take the
  // live bait. A fast stream packs the bait and they hook more readily. A big fish
  // on near the rocks may run into them and cut the line. Every fitted reel works
  // a rig (小型和船 2, 中型漁船 4); the automatic machines do not (hands needed).
  otoshikomi: {
    id: 'otoshikomi',
    name: '落とし込み',
    detail: 'サビキ仕掛けをベイト（イワシ・アジ・サバ）の群れに落として掛け、そのまま底まで落として青物・ハタ類・マダイ・クエに食わせる。ベイトの反応の上で止めて操業する',
    target: 'buri',
    targets: ['buri', 'hiramasa', 'kanpachi', 'madai', 'oomonhata', 'kijihata', 'ara', 'kue'],
    hooks: 1,
    hookSpacing: 0,
    // ベイトの付き: rateMax × stream × shape × the bait's own appetite × density/(density+half). half is high so that a thin or scattered show of bait does not take (仮設定; tools/otoprobe.mjs)
    sabiki: { species: ['iwashi', 'aji', 'masaba'], rateMax: 0.04, half: 0.015, fastStream: 0.25, giveUp: 240, retuneS: 20 },
    baitLife: 480, // s: the bait on the hook tires; then the rig goes up for fresh bait
    // 大物の当たり: biteRateMax × appetite^actPow × density/(density+densityHalf). The big fish are choosy: a dull hour bites far less (actPow) (仮設定; tools/otoprobe.mjs)
    biteRateMax: 0.012,
    densityHalf: 0.00002,
    actPow: 1.5,
    offBottom: 4, // m: where the bait is held, above the bottom
    rockCut: 0.15, // a big fish near the rocks runs into them and cuts the line (クエ: its own bolt)
    oiWait: 0,
    retuneAfter: 120,
    defaultOffBottom: 4,
    defaultFrac: 0.4, // with no echo the sabiki looks for bait at 40% of the depth
    echoThreshold: 0.3,
    fight: true,
    maxStartSpeed: 0.6,
    gearType: 'reel',
    drift: true,
    goodRate: 2,
  },
};

// ---- Method progression (漁法の習熟) ----
export const PROGRESSION = {
  maxLevel: 10,
  // cumulative XP needed to reach level index+1
  xpTable: [0, 30, 80, 150, 240, 350, 480, 640, 830, 1050],
  xpPerFish: 1,
  // small per-voyage experience for time actually spent operating, capped so
  // idling or start/stop spam can't farm it (仮設定)
  xpPerTenOpMinutes: 1,
  xpOpCapPerVoyage: 6,
};

/** Handling skill by level (手際). Level only changes work speed, never fish. */
export function skillForLevel(level) {
  const t = Math.max(0, Math.min(1, (level - 1) / (PROGRESSION.maxLevel - 1)));
  const lerp = (a, b) => a + (b - a) * t;
  return {
    rebait: lerp(15, 5), // s per cycle: bait & ready the rig
    rerig: lerp(45, 15), // s: cut a snagged line and tie a new rig (根掛かり)
    fight: lerp(120, 40), // s: playing a 6 kg 青物 before winding it up (heavier fish take longer)
    snagMul: lerp(1, 0.4), // how often the rig snags on rock (keeping it just off the bottom)
    unhook: lerp(8, 2.5), // s per fish: unhook and stow
    dropSpeed: lerp(1.2, 1.7), // m/s: paying out line
    handRetrieve: lerp(0.7, 1.1), // m/s: hand-hauling speed (hand reel only)
  };
}

/** Longline handling skill by level: baiting/paying out, hauling and unhooking. */
export function longlineSkillForLevel(level) {
  const t = Math.max(0, Math.min(1, (level - 1) / (PROGRESSION.maxLevel - 1)));
  const lerp = (a, b) => a + (b - a) * t;
  return {
    setSpeed: lerp(1.2, 2.4), // m/s: boat speed while the line is paid out (baiting keeps up)
    haul: lerp(0.45, 0.9), // m/s: hand-hauling the line
    unhook: lerp(12, 4), // s per fish
  };
}

/** Trolling handling skill by level. */
export function trollSkillForLevel(level) {
  const t = Math.max(0, Math.min(1, (level - 1) / (PROGRESSION.maxLevel - 1)));
  const lerp = (a, b) => a + (b - a) * t;
  return {
    deploy: lerp(60, 12), // s to set a lure and diving board (fiddly for a novice)
    fight: lerp(30, 10), // s playing the fish before hauling
    haul: lerp(0.8, 1.6), // m/s hand-hauling the trolling line
    unhook: lerp(15, 5), // s per fish
  };
}

export const BOTTOM_RULE = { rock: 0.5, gravel: 0.2, groundK: 1.6, mudNoise: 0.15, mudDepth: 75, mudFade: 40 };
// 泥・砂・礫・岩の順。魚探：海底の帯の厚さ（m）、その下の尾の強さと長さ（m）
export const BOTTOM_ECHO = [
  { thick: 0.8, level: 0.55, len: 1.5 },
  { thick: 1.3, level: 0.75, len: 2.5 },
  { thick: 1.9, level: 0.78, len: 3.0 },
  { thick: 2.4, level: 0.8, len: 3.6 },
];
export const BOTTOM_SONAR = [0.5, 0.7, 0.85, 1]; // ソナーの海底の輪の強さ
export const BOTTOM_SIDE = [-0.06, 0, 0.14, 0.28]; // 左右の帯の明るさに足す

// ---- Equipment ----
// type  = what the item does (sounder / reel / troll)
// mount = which mounting it needs; a boat slot lists the mounts it accepts.
// Effects are explicit fields, not multipliers.
export const EQUIPMENT = {
  sounder_es1: {
    id: 'sounder_es1',
    type: 'sounder',
    mount: 'sounder',
    name: '小型魚探 ES-1',
    price: 0,
    desc: '下向きの単周波（50kHz、幅約44°）。広く拾うが粗い。水深と魚群の反応を時間の履歴で映す。',
    sounder: { halfAngleDeg: 22, binSize: 0.5, maxRange: 200, noise: 0.12, gainK: 350, freq: { main: '50kHz' } },
  },
  sounder_es1w: {
    id: 'sounder_es1w',
    type: 'sounder',
    mount: 'sounder',
    name: '二周波魚探 ES-1W',
    price: 46000,
    desc: '小型の操舵席にも付く二周波。高周波（200kHz・幅15°）で真下を細かく、低周波（50kHz・幅46°）で広く拾い、左右に並べて見られる。',
    sounder: { halfAngleDeg: 7.5, binSize: 0.5, maxRange: 200, noise: 0.1, gainK: 450, low: { halfAngleDeg: 23, binSize: 0.5, maxRange: 200, noise: 0.1, gainK: 450 }, freq: { main: '高 200k', low: '低 50k' } },
  },
  sounder_es2: {
    id: 'sounder_es2',
    type: 'sounder',
    mount: 'sounder_l',
    name: 'プロッタ魚探 ES-2',
    price: 91000,
    desc: '高周波（200kHz・幅12°）と低周波（50kHz・幅46°）の二周波。高周波は真下を細かく、低周波は広く拾う。左右に並べて見られる。反応の深さを数字で出し、底質（泥・砂・礫・岩）を帯で示す。走った線の水深から自作海底図を作る。海図の等深線が 5m ごとになる。大型の操舵室に付ける。',
    sounder: { halfAngleDeg: 6, binSize: 0.25, maxRange: 250, noise: 0.05, gainK: 850, readout: true, bottomId: true, chartStep: 5, low: { halfAngleDeg: 23, binSize: 0.5, maxRange: 250, noise: 0.08, gainK: 850 }, freq: { main: '高 200k', low: '低 50k' }, mapping: 'line' },
  },
  sounder_sv1: {
    id: 'sounder_sv1',
    type: 'sounder',
    mount: 'sounder_l',
    name: 'サイドビュー魚探 SV-1',
    price: 234000,
    desc: 'ES-2と同じ二周波の魚探（高周波200kHz・幅12°と低周波50kHz・幅46°、左右に並べて見られる）に加え、船の左右それぞれ60mの海底と底近くの魚を帯状に映す。測った水深を10mごとに記録し、自分だけの細かい海図（自作海底図）を作る。自作海底図は、左右それぞれ水深と同じ幅まで一度に測れる（水深 30m なら幅 60m）。浅い所ほど細かく走る。大型の操舵室に付ける。',
    sounder: { halfAngleDeg: 6, binSize: 0.25, maxRange: 250, noise: 0.05, gainK: 850, readout: true, bottomId: true, chartStep: 5, low: { halfAngleDeg: 23, binSize: 0.5, maxRange: 250, noise: 0.08, gainK: 850 }, freq: { main: '高 200k', low: '低 50k' }, side: { range: 60, res: 5 }, mapping: 'swath' },
  },
  reel_hand: {
    id: 'reel_hand',
    type: 'reel',
    mount: 'reel',
    name: '手巻きリール',
    price: 0,
    desc: '手で巻き上げる。巻いている間は手がふさがる。巻上げ速度は手際（漁法レベル）で少し上がる。',
    reel: { retrieve: null, maxDepth: 80, model: 'hand' },
  },
  reel_electric: {
    id: 'reel_electric',
    type: 'reel',
    mount: 'reel',
    name: '電動リール DR-1',
    price: 29000,
    desc: 'モーターで巻き上げる。巻いている間も手が空く。深いタナほど回収時間の短縮が大きい。対応水深150m。',
    reel: { retrieve: 2.6, maxDepth: 150, model: 'electric' },
  },
  troll_tr1: {
    id: 'troll_tr1',
    type: 'troll',
    mount: 'troll',
    name: '曳縄具 TR-1',
    price: 20000,
    desc: '船尾に竿2本と潜行板付きの仕掛け。曳縄（サワラ狙い）ができるようになる。航路を決めれば航行と仕掛けの作業は自動。',
    troll: { lines: 2, lineLength: 40, lureDepths: [3, 7], spread: [3, 3], towSpeed: 2.6 },
  },
  troll_tr2: {
    id: 'troll_tr2',
    type: 'troll',
    mount: 'troll_l',
    name: '曳縄具 TR-2（アウトリガー）',
    price: 72000,
    desc: '両舷に張り出すアウトリガーで仕掛けを4本、幅広く曳く。取り込みは一人なので、同時に掛かると順番になる。中型の船尾に付ける。',
    troll: { lines: 4, lineLength: 40, lureDepths: [3, 7, 2, 5], spread: [3, 3, 10, 10], towSpeed: 2.6 },
  },
  longline_ll1: {
    id: 'longline_ll1',
    type: 'longline',
    mount: 'longline',
    name: '延縄具 LL-1（針100本）',
    price: 24000,
    desc: '餌付きの針100本を6m間隔に並べた縄（約600m）と、両端のブイ。海底に張って浸け、あとで揚げる。小型和船では船尾に付けるので、曳縄具とは付け替えになる。',
    longline: { hooks: 100, spacing: 6, maxDepth: 120 },
  },
  sonar_cs1: {
    id: 'sonar_cs1',
    type: 'sonar',
    mount: 'sonar',
    name: 'サーチライトソナー CS-1',
    price: 390000,
    desc: '船底から細い音のビームを1本出し、少しずつ回して船のまわり75〜600mを見回す。俯角（ビームを下げる角度）で見る深さの層を選ぶ。群れは色のかたまり、海底は輪で映る。中型漁船の船底に付ける。',
    sonar: { ranges: [75, 150, 225, 300, 450, 600], range0: 3, steps: [6, 12, 24], step0: 12, beamH: 8, beamV: 10, tvgR: 350 }, // the turn takes (sector ÷ step) × (2 × range ÷ 1500 + 0.05) s on the screen at ×1 (faster when the game is sped up)
  },
  hauler_lh1: {
    id: 'hauler_lh1',
    type: 'hauler',
    mount: 'hauler',
    name: '揚げ縄機 LH-1',
    price: 52000,
    desc: '延縄を機械で巻き上げる。揚げ縄の速さが腕前によらず毎秒1.3mになる（手で揚げるとLv1で0.45、Lv10で0.9m）。魚を外すのは手作業のまま。延縄具がないと使い道はない。',
    hauler: { haul: 1.3 },
  },
  rod_jg1: {
    id: 'rod_jg1',
    type: 'rod',
    mount: 'rod',
    name: 'ジギングロッド JG-1（ジグ付き）',
    price: 24000,
    desc: 'ジギング用の竿と手巻きリール、メタルジグ一式。竿立てに置き、漁法「ジギング」ができるようになる。根掛かりで失くしたジグは帰港時に買い足す（1個あたりの代金がかかる）。対応水深120m。',
    rod: { reel: { retrieve: null, maxDepth: 120, model: 'hand' }, jigPrice: 1200 },
  },
  lights_ld1: {
    id: 'lights_ld1',
    type: 'lights',
    mount: 'lights',
    name: 'LED集魚灯 LD-1',
    price: 117000,
    desc: '屋根に付ける集魚灯。夕方から夜に点けると、まわりのイカが船の下に寄ってくる。これがあると港で「夕方から出る（イカ釣り）」を選べ、日没の少し前に出て夜中（1〜3時ごろ）まで漁ができる。',
    lights: { power: 1, reach: 250, fuelPerHour: 0 },
  },
  // メタハラ集魚灯（PLAN_R19 段3・C408）: metal-halide bulbs hung in a row from a wire over the boat — brighter and further-reaching
  // than the LED lamp (squid come in from further away and sooner), but the generator runs while it is lit: fuel for every hour.
  lights_mh1: {
    id: 'lights_mh1',
    type: 'lights',
    mount: 'lights',
    name: 'メタハラ集魚灯 MH-4',
    price: 195000,
    desc: '船の上に張った線から、かさ付きのメタルハライド電球を並べて下げる集魚灯。LED集魚灯 LD-1 より明るく、光の届く範囲が広い（まわりのイカが遠くから早く寄る）。点けている間は発電機を回すので、1時間ごとに燃料代がかかる。「夕方から出る（イカ釣り）」を選べるのは LD-1 と同じ。',
    lights: { power: 1.8, reach: 380, fuelPerHour: 1000 },
  },
  // 自動釣り機（本作設定・第3期）: a machine on a bow rod holder of the medium boat
  // that drops, works, winds up and takes the fish off by itself — no hands
  // needed, slower than a skilled fisher. Rigs that need no bait (サビキ・イカ角):
  // 一本釣り and イカ釣り only.
  machine_af1: {
    id: 'machine_af1',
    type: 'machine',
    mount: 'machine',
    name: '自動釣り機 AF-1',
    price: 59000,
    desc: '中型漁船の船首の竿受けに付ける機械。仕掛けの上げ下げ・しゃくり・取り込みを人の手を使わずにする（手の作業より遅い）。餌の要らない一本釣り（サビキ）とイカ釣りで動く。対応水深150m。',
    reel: { retrieve: 2.0, maxDepth: 150, model: 'machine' },
    machine: { prep: 14, unhook: 7, methods: ['handline', 'ika'] },
  },
};

// What each upgrade changes and where you will notice it in play — shown when
// buying and right after fitting (players could not tell what ES-2 did).
export const GUIDES = {
  sounder_es1w: {
    changes: [
      '二周波になる。高周波（幅15°）は真下だけを細かく映し、低周波（幅46°）は広く拾う。左右に並べて見られる（キー 7）。',
      '低周波だけに映る反応は、真下ではなく横にいる。青物やマダイは、低周波に先に映る。',
      '雑音が少し減り、弱い反応を少し拾う。表示の細かさ・探れる深さは ES-1 と同じ。',
    ],
    inPlay: [
      '走って探すときは低周波、止める場所を決めるときは高周波。',
      '自動の棚は高周波を読み、何も映らないときだけ低周波の反応に合わせる。',
    ],
    note: '魚の種類・食い気・どの漁が良いかは表示しません（見立てはプレイヤーが行う）。',
  },
  sounder_es2: {
    changes: [
      '高周波のビームがとても細くなる（幅12°）。低周波は幅46°。真下の狭い範囲だけを映すので、群れの真上にいるときだけ反応が濃く出て、外れるとすぐ薄くなる。近くの別の群れや底の起伏が混ざりにくい。',
      '感度が上がり雑音が減る。ES-1ではほとんど見えなかった薄い反応（散らばったマダイ、群れの縁）が青〜緑で映る。',
      '表示の細かさが2倍（0.5m→0.25m）。底べったりの反応が底の線から離れて見え、群れの上端・下端がはっきりする。',
      '魚群反応の深さを数字で表示する（例：「反応 21〜25m・底から3m」）。',
      '二周波になる：高周波（200kHz）は真下を細かく、低周波（50kHz）は広く拾う。左右に並べて見られる（7）。低周波だけに映る反応は、真下ではなく横にいる。',
      '探れる深さ 200m→250m（北東の深場の溝の底まで）。',
      '底質の帯：泥・砂・礫・岩を色で示す。アマダイのいる泥場・砂場を探す手掛かり。',
      '自作海底図：走った真下の水深が残る。線の間が 90m 以内なら面に補う（薄い色。小さな根は見落とす）。細かく往復するほど正しくなる。',
      '海図の等深線が 5m ごと。',
    ],
    inPlay: [
      '一本釣り：群れの真上に止まれたかが分かりやすい。自動のタナ合わせも、薄い群れの反応を拾って合わせやすくなる。',
      '延縄：マダイが薄く散っている場所を、通りがかりに魚探で見つけやすくなる。',
    ],
    note: '魚の種類・食い気・どの漁が良いかは表示しません（見立てはプレイヤーが行う）。',
  },
  sounder_sv1: {
    changes: [
      '真下の魚探はES-2と同じ（二周波・細いビーム・高い感度・反応の深さの数字・底質の帯・5m ごとの海図の等深線。低周波だけに映る反応は、真下ではなく横にいる）。',
      '左右の帯：船の左右60mずつの海底を、走りながら帯状に映す（サイドビュー）。硬い岩や漁礁は明るく、海底の起伏は明暗と影で、底近くの魚は明るい点で出る。真下を通らなくても、横にある小さな瀬や漁礁、底の魚に気づける。',
      '自作海底図：左右それぞれ水深と同じ幅まで一度に測れる（水深 30m なら幅 60m）。浅い所ほど細かく走る。測った水深を10mごとに記録し、海図に細かい等深線（2mごと）として重ねる。線の間が 90m 以内なら面に補う。翌日以降も残り、印を付けた瀬や漁礁の形を後から確かめられる。',
    ],
    inPlay: [
      '海図に載っていない小さな瀬・大きな根・漁礁を探すとき、左右120mの幅で一度に調べられる。',
      '走った所の細かい地形が海図に残るので、根魚や青物の付き場（根の肩・漁礁の際）を予想しやすくなる。',
    ],
    note: '魚の種類は表示しません。映るのは地形と、底近くに何かがいる反応です。',
  },
  machine_af1: {
    changes: ['中型漁船の船首の竿受け（2か所）に付けられる。一本釣りとイカ釣りで、仕掛けが1本増える。', '餌付けも取り込みも機械がするので、釣り人の手が空くのを待たない（1尾7秒・仕掛けの準備14秒）。'],
    inPlay: ['操業パネルに「船首右（自動）」の行が増える。根魚・泳がせ・ジギングでは使わない（人の手が要る釣り）。'],
  },
  reel_electric: {
    changes: ['巻き上げが速い（毎秒2.6m。手巻きは腕前で0.7〜1.1m）。深いタナほど1回の手返しが短くなる。', '巻いている間も手が空くので、2本仕掛けのもう1本の作業が止まらない。', '届く深さ 80m→150m。'],
    inPlay: ['操業パネルの「回収」の段階が短くなり、同じ時間に流せる回数が増える。'],
  },
  troll_tr1: {
    changes: ['曳縄（サワラ）ができるようになる。船尾から仕掛け2本（潜行板3m・7m）を曳く。'],
    inPlay: ['海図で航路を決めて Space。航行と仕掛けの作業は自動。サワラは水温が上がる時期に沖や駆け上がりへ回ってくる。'],
  },
  troll_tr2: {
    changes: ['仕掛けが4本になる（外側2本はアウトリガーで横10m）。広い幅を一度に探れる。', '取り込みは手の数だけ同時（1人なら順番）。甲板員を乗せると待ちが減る。'],
    inPlay: ['濃い群れを通ったときの掛かりが増える（試験ではLv10・30分で TR-1 19本 → TR-2 25本）。'],
  },
  longline_ll1: {
    changes: ['延縄（マダイ）ができるようになる。針100本・約600mの縄を海底に張り、浸けて、あとで揚げる。'],
    inPlay: ['張る向きは今の向きか海図で決める。浸けている間は他の漁ができる。揚げるときは L（確認あり）。'],
  },
  sonar_cs1: {
    changes: [
      '船のまわりを丸く見る（船首が上）。距離は 75〜600m。魚探が真下しか見ないのに対し、まわりの群れや瀬の方向と距離が分かる。',
      '画面は地図ではない。俯角（ビームを下げる角度）で決まる深さの層だけが映る。遠いほど深い所を見ている。',
      '海底は輪で映る。輪の内側のこぶが瀬や漁礁。底にべったりの魚は海底に隠れるので、俯角を浅くして輪を外へ逃がす。',
    ],
    inPlay: [
      '距離（, .）と俯角（Y U）を合わせて探す。近づくほど俯角を下げる。真上に来たら魚探で確かめる。クリックで印。',
    ],
    note: '魚の種類は表示しません。反応の大きさ・動き・場所から見立てます。',
  },
  lights_ld1: {
    changes: [
      '港で「夕方から出る（イカ釣り）」を選べるようになる（日没の20分前に出港し、日没の8時間後・遅くとも翌3時までに帰港）。',
      '漁法に「イカ釣り」が加わる。暗くなると集魚灯の光でまわり数百mのイカが船の下に寄り、各リールのイカ角で自動で釣る。',
    ],
    inPlay: [
      'イカは昼は深い所の底近くにいて、夕方に浮いてくる。イカのいる沖の深い所で灯を点けて、寄ってくるのを待つ。',
      '寄ったイカは魚探に船の真下の反応として映る。反応が薄ければ場所を変える判断になる。',
    ],
    note: 'まだ明るいうちは灯が効きにくい（日没後に効く）。',
  },
  lights_mh1: {
    changes: [
      'LD-1 と同じく、港で「夕方から出る（イカ釣り）」を選べ、漁法に「イカ釣り」が加わる。',
      '灯の明るさが LD-1 の1.8倍、届く範囲が約250m → 約380m（群れの広がりに足す）。群れの真ん中から外れていても、イカが寄ってくる。',
      '暗くなってから操業している間、1時間ごとに燃料代（ふつうで1,000）がかかる。精算に「集魚灯の発電」として出る。',
    ],
    inPlay: [
      '寄るのが早いので、魚倉が先に満杯になりやすい。満杯になったら早めに帰港できる。',
      '和船は魚倉が小さく（120kg・イカ約480杯）、LD-1 でも満杯になる夜が多い。差が出るのは中型漁船（320kg）で、群れの真ん中を外したとき。',
    ],
    note: 'まだ明るいうちは効かない（日没後に効く）のは LD-1 と同じ。',
  },
  hauler_lh1: {
    changes: ['揚げ縄を機械で巻き上げる（毎秒1.3m、腕前によらない）。魚を外すのは手作業のまま。'],
    inPlay: ['揚げ縄の時間が短くなる（試験ではLv1で24分→9分）。同じ日に何度も張りやすくなる。'],
  },
};

/** Can this item be mounted on this boat slot? */
export function fits(item, slot) {
  return !!item && !!slot && slot.accepts.includes(item.mount);
}

/** Sale value of an item taken off the boat (simple, provisional). */
export function sellValue(item) {
  return item.price > 0 ? Math.round(item.price * 0.5) : 300;
}

// ---- Boats ----
// Performance is exactly what is listed — a used boat performs like a new one.
export const BOATS = {
  skiff_1: {
    id: 'skiff_1',
    name: '小型和船',
    length: 7.5,
    holdKg: 120,
    speeds: [-1.5, 0, 0.8, 2.0, 4.5, 8.0], // throttle levels (m/s)
    throttleNames: ['後進', '停止', '極微速', '微速', '半速', '全速'],
    steps: { stop: 1, deadSlow: 2, slow: 3, half: 4, full: 5 },
    accel: 0.4,
    maxTurn: 0.2, // rad/s at full rudder
    windage: 0.025, // drift fraction of wind speed
    fuelPerKm: 100, // PLAN_R20 段3（C413）
    tradeIn: 80000, // PLAN_R20 段3（C413）
    range: { maxY: 9300, label: '岸から約9km まで（二級小型船舶の区域）。岸沿いは東西どこへでも' }, // 航行区域 (game setting; PLAN_R15 段4)
    slots: [
      { id: 'helm_sounder', label: '操舵席（魚探）', accepts: ['sounder'] },
      { id: 'starboard_reel', label: '右舷 竿受け', accepts: ['reel'], rig: '右舷' },
      { id: 'port_reel', label: '左舷 竿受け', accepts: ['reel'], optional: true, rig: '左舷' }, // 第3期後半: two rods (落とし込み・一本釣り)
      { id: 'stern_troll', label: '船尾（曳縄・延縄）', accepts: ['troll', 'longline'], optional: true },
      { id: 'starboard_hauler', label: '右舷前（揚げ縄機）', accepts: ['hauler'], optional: true },
      { id: 'roof_lights', label: '屋根（集魚灯）', accepts: ['lights'], optional: true },
      { id: 'rod_rack', label: '竿立て（ジギング）', accepts: ['rod'], optional: true },
    ],
  },
  cruiser_2: {
    id: 'cruiser_2',
    name: '中型漁船',
    length: 9.9,
    holdKg: 320,
    speeds: [-1.8, 0, 0.9, 2.2, 5.0, 10.0],
    throttleNames: ['後進', '停止', '極微速', '微速', '半速', '全速'],
    steps: { stop: 1, deadSlow: 2, slow: 3, half: 4, full: 5 },
    accel: 0.32,
    maxTurn: 0.17,
    windage: 0.018, // heavier hull: the wind pushes it less
    fuelPerKm: 200, // PLAN_R20 段3（C413）
    tradeIn: 360000, // PLAN_R20 段3（C413）
    range: { maxY: null, label: '岸から9kmより沖も、海域のどこでも（七つ曽根まで全速で片道45分ほど）' },
    slots: [
      { id: 'helm_sounder', label: '操舵室（魚探・大型可）', accepts: ['sounder', 'sounder_l'] },
      { id: 'starboard_reel', label: '右舷 竿受け', accepts: ['reel'], rig: '右舷' },
      { id: 'port_reel', label: '左舷 竿受け', accepts: ['reel'], optional: true, rig: '左舷' },
      // 第3期: two more rod holders at the bow — a reel, or an automatic fishing machine
      { id: 'bow_starboard_reel', label: '船首右 竿受け（リール・自動釣り機）', accepts: ['reel', 'machine'], optional: true, rig: '船首右' },
      { id: 'bow_port_reel', label: '船首左 竿受け（リール・自動釣り機）', accepts: ['reel', 'machine'], optional: true, rig: '船首左' },
      { id: 'stern_troll', label: '船尾 曳縄（アウトリガー可）', accepts: ['troll', 'troll_l'], optional: true },
      { id: 'deck_longline', label: '後部甲板（延縄）', accepts: ['longline'], optional: true },
      { id: 'starboard_hauler', label: '右舷前（揚げ縄機）', accepts: ['hauler'], optional: true },
      { id: 'hull_sonar', label: '船底（ソナー）', accepts: ['sonar'], optional: true },
      { id: 'roof_lights', label: '屋根（集魚灯）', accepts: ['lights'], optional: true },
      { id: 'rod_rack', label: '竿立て（ジギング）', accepts: ['rod'], optional: true },
    ],
  },
};

// ---- Boats for sale (造船所・中古船) ----
// New: every slot empty — move your gear over and build the layout you want
// (a basic sounder is fitted if none of yours fits). Used: cheaper, comes with
// the previous owner's gear already fitted. No hidden faults either way.
export const BOAT_OFFERS = [
  { id: 'new_cruiser', kind: 'new', model: 'cruiser_2', price: 840000, title: '新艇 中型漁船', note: '取付位置はすべて空き。今の装備を移し、好きな構成にできる。', included: {} },
  { id: 'used_cruiser_a', kind: 'used', model: 'cruiser_2', price: 460000, title: '中古 中型漁船（元「第三浜丸」・船齢12年）', note: '一本釣り向けの装備付き。', included: { helm_sounder: 'sounder_es1', starboard_reel: 'reel_hand', port_reel: 'reel_hand' } },
  { id: 'used_cruiser_b', kind: 'used', model: 'cruiser_2', price: 640000, title: '中古 中型漁船（元「千代丸」・船齢8年）', note: '大型魚探と電動リール、曳縄具付き。', included: { helm_sounder: 'sounder_es2', starboard_reel: 'reel_electric', stern_troll: 'troll_tr1' } },
  { id: 'new_skiff', kind: 'new', model: 'skiff_1', price: 240000, title: '新艇 小型和船', note: '小回りが利き、燃料が少なくて済む。', included: {} },
  { id: 'used_skiff', kind: 'used', model: 'skiff_1', price: 140000, title: '中古 小型和船（船齢15年）', note: '最低限の装備付き。', included: { helm_sounder: 'sounder_es1', starboard_reel: 'reel_hand' } },
];

// ---- Crew (乗組員) ----
// A deckhand hired for one voyage adds a second pair of hands: hand jobs on
// two rigs / four trolling lines wait less, and on the longline he unhooks
// while the fisher keeps hauling. He works at the fisher's own pace (same
// handling skill). Optional: everything works without him (handover §4.1).
export const CREW = {
  wage: 12000, // G per voyage, paid at settlement with the other costs (仮設定) — PLAN_R20 段3（C413）
  label: '甲板員',
};

// 延縄の縄（R07）: one comes with the longline gear; up to two more can be
// bought, each laid on its own (separate places, separate soaks).
export const LONGLINE_LINES = { max: 3, extraPrice: 20000 }; // PLAN_R20 段3（C413）

// ---- 難易度（R05）: chosen when a new game starts and fixed for that save. ----
// Mostly the money changes (and, since R9, how much of the drift is shown) — the sea, the fish, their bite and the weather are
// the same at every level. price: what the fish fetch; cost: ice, bait, fuel,
// the deckhand; gear: equipment, boats, lines, jigs (and what they sell for).
// 流され方の手助け（R9 段4）: how much of the boat's drift the screen shows before the boat stops. 'full' = the predicted line, the place
// to stop over a reef and the drift chip; 'line' = the line and the chip; 'chip' = the chip only (what the boat does now).
// Computed from the tide, the wind and the boat's windage only — never from the fish.
export const DRIFT_AID = { lineS: 180, settleS: 60, warnDeg: 30 };
export const DIFFICULTY = {
  easy: { id: 'easy', driftAid: 'full', name: 'やさしい', price: 1.2, cost: 0.75, gear: 0.8, startFunds: 30000, desc: '魚が高く売れ、経費と装備が安い。のんびり漁師を楽しみたい人向け。' },
  normal: { id: 'normal', driftAid: 'line', name: 'ふつう', price: 1, cost: 1, gear: 1, startFunds: 10000, desc: '釣れない日は赤字。腕と判断で少しずつ船と装備を良くしていく。' },
  hard: { id: 'hard', driftAid: 'chip', name: 'きびしい', price: 0.85, cost: 1.3, gear: 1.25, startFunds: 3000, desc: '相場が安く経費がかさむ。漁場と漁法の選び方が暮らしに直結する。' },
};

// 漁師の勘（R09）: [the level at which the hunch starts to come, the level from which it names the likely cause (——のあと)] per difficulty.
// The harder the sea, the longer the player reads it alone (PLAN_R15 段2).
export const HUNCH = { easy: [1, 1], normal: [3, 5], hard: [5, 8] };

// ---- 相場（R19・本作設定） ----
// The price of a fish moves from day to day: plentiful (in season) fish sell
// cheaper, scarce ones dearer, and after a rough day (few boats out) prices
// rise. The price follows the whole market, never one boat's catch.
export const MARKET = {
  seasonSwing: 0.3, // in-season fish up to 15% cheaper, out-of-season up to 15% dearer
  dailySwing: 0.12, // the day-to-day wobble (smooth across days: yesterday's board hints at today)
  afterRough: 1.15, // the day after a rough day
};


// ---- 注文（R02）: requests from the market and the cooks — take them or not. ----
export const ORDERS = {
  maxActive: 3, // accepted and not yet done
  perDay: [1, 3], // offered each morning
  days: [1, 3], // days to deliver (including today)
  bonus: [0.25, 0.6], // added to the market price for the ordered kg
  // the size of one lot (kg) of each fish; an order asks for 12-37% of it (up to 60)
  lotKg: { aji: 200, isaki: 120, masaba: 500, sawara: 200, shiira: 300, yokowa: 200, madai: 120, akaamadai: 40, shiroamadai: 20, kasago: 40, kijihata: 30, akahata: 30, oomonhata: 30, ara: 30, kue: 20, buri: 400, hiramasa: 300, kanpachi: 250, kensaki: 300, yari: 300 },
};

export const ECONOMY = {
  startFunds: 10000, // the 「ふつう」 start (DIFFICULTY.normal.startFunds)
  currency: 'G',
  tripBaseCost: 3000, // 氷・餌など1航海の定額（PLAN_R20 段3（C413））
  fuelPerKm: 100, // under power (default; boats set their own) — PLAN_R20 段3（C413）
  playtestFunds: 1500000, // the playtest save's funds (tests/e2e/fixtures/make-rich-save.mjs)
};

export const START_PROFILE = {
  boatModel: 'skiff_1',
  boatName: 'はやせ丸',
  slots: { helm_sounder: 'sounder_es1', starboard_reel: 'reel_hand', port_reel: null, stern_troll: null, starboard_hauler: null, roof_lights: null, rod_rack: null },
};

// ---- Tide (潮回り) table by day number modulo the cycle length (game calendar) ----
// The cycle is as long as a season (15, 6 or 5 days): one lap of the table per season.
export const TIDE_CYCLES = {
  15: [
    ['大潮', 0.34], ['大潮', 0.34], ['中潮', 0.26], ['中潮', 0.24], ['中潮', 0.22],
    ['小潮', 0.15], ['小潮', 0.14], ['小潮', 0.14], ['長潮', 0.09], ['若潮', 0.12],
    ['中潮', 0.21], ['中潮', 0.24], ['中潮', 0.27], ['大潮', 0.34], ['大潮', 0.34],
  ],
  6: [['大潮', 0.34], ['中潮', 0.25], ['小潮', 0.14], ['長潮', 0.09], ['若潮', 0.12], ['中潮', 0.24]],
  5: [['大潮', 0.34], ['中潮', 0.25], ['小潮', 0.14], ['若潮', 0.11], ['中潮', 0.24]],
};
export const TIDE_CYCLE = TIDE_CYCLES[15];
// day d uses TIDE_CYCLES[n][(d + TIDE_OFFSETS[n]) % n]: day 1 is always 中潮 just before 大潮
export const TIDE_OFFSETS = { 15: 10, 6: 4, 5: 3 };
export const TIDE_OFFSET = TIDE_OFFSETS[15];
/** Seconds the high water moves later each day: 15 days = 50 minutes; otherwise TIDE_PERIOD / the days of a cycle. */
export const HW_STEP = { 15: 3000, 6: 7452, 5: 8942 };
/** 対馬暖流 background strength by season index (spring, summer, autumn, winter). */
export const KURO_SEASON = [1.0, 1.25, 1.15, 0.8];
export const TIDE_PERIOD = 44712; // 12.42 h

// ---- Fishing peers (漁師仲間) ----
/**
 * 沖の旨味と、日による当たり外れ（本作設定）。港から遠い漁場（沖）は、ふつうの日に群れが大きく、大きい魚が多い。
 * ただし日ごとに「沖が当たる日」「近海が当たる日」「並」が決まり（天気と、日の種）、風の強い日は沖が落ちる。
 * 近海（港から nearR 以内）と沖（farR 以上）の間は、距離に応じてなめらかにつなぐ。
 */
export const OFFSHORE = {
  nearR: 4000,
  farR: 9000,
  farBase: 4.5, // an ordinary day: the far schools are this much bigger
  sizeShift: 0.95, // out there, this share of the small fish are the next size up
  windMin: 6.5, // m/s: from here the far grounds are rough
  windFar: 0.85,
  modes: [
    { id: 'far', p: 0.4, near: 0.8, far: 1.5 }, // 沖が当たる日
    { id: 'near', p: 0.3, near: 1.35, far: 0.6 }, // 近海が当たる日
    { id: 'even', p: 0.3, near: 1, far: 1 }, // 並
  ],
};

/**
 * 沖の群れの数（本作設定）: out beyond the coastal reefs the open sea is wide, and a boat that runs for an hour should still
 * meet fish now and then. Each day the sea is cut into `cell`-sized squares; a square beyond `nearR` of the port holds, with
 * a chance that grows with the distance (to `pMax` at `fullR`), one school of アジ・マダイ・青物 in the water over the flats.
 * `mix`: the share of each kind. Measured with tools/encounter.mjs (the distance from a point of the sea to the nearest school).
 */
export const OPEN_SEA = {
  nearR: 4000,
  minY: 3300, // beyond the small boat's navigation zone (y 3000): its sea is as it was
  fullR: 9000,
  cell: 1200,
  pMax: 0.9,
  // by kind: the share, and the depths (m) it lives over. アジ・マダイ sit over the flats; 青物 roam over any depth; イカ keep to the deep water
  mix: { aji: 0.4, madai: 0.25, blue: 0.35, squid: 0.5 },
  depth: { aji: [22, 130], madai: [22, 110], blue: [25, 400], squid: [90, 400] },
};

/**
 * 漁師仲間の釣果の目安（本作設定）: what a peer reports is about what a poor player catches — about 40% of what a
 * Lv1 fisher at the right spot (the balance bot) takes in an hour of the same method. Measured with tools/econone.mjs
 * (per operating hour: 一本釣り 25.7尾, 根魚 7.6尾, 泳がせ 6.3尾, ジギング 1尾, 落とし込み 1.6本); the other methods' peers
 * were already at or under that level. These two were far above it, so their counts are scaled.
 */
export const PEER_CATCH = { handline: 0.4, otoshikomi: 0.4 };

export const PEERS = {
  gen: { id: 'gen', name: '源さん', method: 'handline', areas: ['北の瀬', '西の根'], desc: '一本釣り一筋。瀬と根のアジに詳しい。' },
  hamada: { id: 'hamada', name: '浜田さん', method: 'troll', areas: ['東の駆け上がり', '沖の平場'], desc: '曳縄でサワラを追う。沖と駆け上がりをよく走る。' },
  matsu: { id: 'matsu', name: '松じい', method: 'longline', areas: ['沖の平場', '東の駆け上がり', '西の根'], desc: '延縄でマダイを獲る古株。序盤の数日は遠くの漁場に出ていて、7日目の朝から港で話が聞ける。', fromDay: 7 },
  // 第2期（R20）: a peer for every method
  kuroki: { id: 'kuroki', name: '黒木さん', method: 'negyo', areas: ['西の根', '北の瀬', '南の浅場'], desc: '根魚釣りひと筋。根と漁礁を細かく回る。潮の緩む時間を大事にする。', fromDay: 2 },
  oda: { id: 'oda', name: '小田さん', method: 'oyogase', areas: ['北の瀬', '東の駆け上がり', '沖の平場'], desc: '活きアジの泳がせで青物を狙う。ベイトの反応を追いかけて走り回る。', fromDay: 3 },
  nakamura: { id: 'nakamura', name: '中村さん', method: 'jigging', areas: ['北の瀬', '東の駆け上がり', '沖の平場'], desc: 'ジギングで青物を追う若手。ベイトの反応と潮目をよく見ている。サバに泣かされることも多い。', fromDay: 2 },
  iwasaki: { id: 'iwasaki', name: '岩崎さん', method: 'otoshikomi', areas: ['西の大瀬', '島の瀬', '北の瀬', '沖の瀬'], desc: '中型漁船で遠くの瀬まで走る落とし込みの名人。サビキに付いたベイトで大物を狙う。', fromDay: 5 },
  araki: { id: 'araki', name: '荒木船長', method: 'oyogase', label: '沖回り', areas: ['七つ曽根', '西の大瀬', '島の瀬', '東の曽根', '大瀬戸', '東の大島', '沖の大島'], desc: '中型漁船で遠い漁場を日替わりで回る船長。沖と近海のどちらが当たったかも、ひとこと教えてくれる。', fromDay: 8 },
  yoshimura: { id: 'yoshimura', name: '吉村さん', method: 'ika', areas: ['沖の深み', '北の瀬'], desc: '夕方から集魚灯を点けてイカを釣る。朝の港では前の晩の話をしてくれる。', fromDay: 4 },
};

// Time bands used to tag logs and compare similar conditions.
export const TIME_BANDS = [
  { id: 'dawn', label: '早朝', from: 0, to: 7 },
  { id: 'morning', label: '朝', from: 7, to: 10 },
  { id: 'midday', label: '昼', from: 10, to: 13 },
  { id: 'afternoon', label: '午後', from: 13, to: 24 },
];

// Port briefing happens at this game time of the day being prepared.
export const BRIEFING_T = 3.5 * 3600; // before the earliest departure of the year (summer, about 04:10)

// ---- Early-season script (序盤の海の筋書き・仮設定) ----
// Days 0-6 of a new save use these conditions and fish so that the three
// information scenarios of the handover (§7.5) occur. Reports are still
// generated from this world like any other day. Later days are procedural.
//   d1: a peer's fresh catch report points to a new place (北の瀬)
//   d2: same tide class and calm wind as d1 -> reproduce a past success
//   d3-4: water warms, サワラ arrive (needs trolling gear)
//   d5: 大潮 + strong wind, the 北の瀬東 school has thinned -> switch
export const SEASON_SCRIPT = {
  0: { cond: { windSpeed: 2.5, windDirDeg: 225, waterTemp: 14.7 }, aji: [['kita_e', 620, 0.3], ['nishi', 380, 0.25]], sawara: [] },
  1: { cond: { windSpeed: 2.4, windDirDeg: 200, waterTemp: 14.9 }, aji: [['kita_e', 640, 0.32], ['nishi', 360, 0.25], ['minami', 300, 0.05]], sawara: [] },
  2: { cond: { windSpeed: 3.2, windDirDeg: 210, waterTemp: 15.1 }, aji: [['kita_e', 600, 0.3], ['nishi', 380, 0.22]], sawara: [] },
  3: { cond: { windSpeed: 3.0, windDirDeg: 30, waterTemp: 15.4 }, aji: [['kita_e', 560, 0.3], ['nishi', 400, 0.25], ['higashi_s', 300, 0.2]], sawara: [['higashi', 40]] },
  4: { cond: { windSpeed: 4.5, windDirDeg: 40, waterTemp: 15.6 }, aji: [['kita_e', 170, 0.3], ['nishi', 420, 0.25], ['higashi_s', 320, 0.2]], sawara: [['higashi', 45], ['oki', 30]] },
  5: { cond: { windSpeed: 7.6, windDirDeg: 45, waterTemp: 15.8 }, aji: [['kita_s', 380, 0.3], ['nishi', 420, 0.25]], sawara: [['higashi', 50], ['oki', 35]] },
  6: { cond: { windSpeed: 3.4, windDirDeg: 60, waterTemp: 15.9 }, aji: [['kita_s', 420, 0.3], ['nishi', 400, 0.25], ['higashi_n', 320, 0.2]], sawara: [['oki', 40]] },
};

// PLAN_R20 段2（C412）: 当たり日 of the grounds a small boat reaches (仮設定). The days are cut into blocks of `blockDays`; in a season
// a ground lists in its `hit`, a block is a 当たり with probability p: the ground's fish are k times as many, a few more of them
// large (bigAdd), and they are always there (an episode that is absent, or the ground's day off, does not apply).
export const COAST_HIT = { blockDays: 3, p: 0.3, k: 2.2, bigAdd: 0.1 };

/**
 * 子群れ（本作設定）: a school seldom stands alone — smaller groups of the same fish keep a few hundred metres off it and
 * move with it. Near the port they are split off the main school (the fish are not more); out at sea (w → 1) there are more
 * of them, they spread farther and they are added (the sea out there holds more fish; `farAdd`: how much of the share is added
 * rather than split off: 1 adds the groups' fish; 2 adds them to the school's own count as well). k = min..max (+ farMore·w) groups of `share` (of the school's fish, less the farther they lie), each
 * `minD`..`maxD` m from it (maxD × (1 + (farD − 1)·w)); σ = sigmaK × the school's (at least minSigma). `minTotal`: no groups
 * for schools smaller than this.
 */
export const SATELLITES = { min: 2, max: 4, farMore: 0, minD: 200, maxD: 1500, farD: 1.5, share: 0.12, sigmaK: 0.6, minSigma: 15, minTotal: 30, farAdd: 2 };

/**
 * 散り魚（本作設定）: around every school some fish are spread wide and thin — on the sounder a few dots a ping, more of them
 * the nearer the school. `share`: the school's fish that are spread (the same fish as the school's counts, drawn a second time
 * for the echo and the catch: whatever is caught comes off the school). σF = clamp(k·σH, minR, maxR) × (1 + (farK − 1)·w)
 * (w: 0 near the port → 1 far out, as in applyZoneLuck). `zK`: how much taller than the school the spread is. `dotTs`: how
 * strong a dot is on the sounder (kept under 0.3 × the 0.75..1 scatter, so a dot never passes the 0.3 and 0.35 thresholds that the tana, the hunch and the bait hint read). `minTotal`: schools smaller than this have none. Reef fish, burrowers and lit squid have none.
 */
export const FRINGE = { share: 0.35, k: 6, minR: 250, maxR: 900, farK: 1.8, zK: 3, dotTs: 0.3, minTotal: 20 };

/**
 * 1日試遊（本作設定）: a single made-up day on which every ground is at its best. The sea is the one real world of the seed,
 * but each school is the biggest one that ground held on any of the `scanDays` days from `scanFrom` (a year), the weather is
 * fair and calm, the water is at the middle of the fishes' comfortable range and both near and far grounds are lucky.
 * `day` is the day number used for it (the day before it shows the same sea to the peers' yesterday); a middle tide.
 */
export const TRIAL = {
  day: 2962,
  scanFrom: 61,
  scanDays: 60,
  windSpeed: 2.2,
  waterTemp: 19,
  luck: { near: 1.3, far: 1.4 },
};
export const isTrialDay = (d) => d === TRIAL.day || d === TRIAL.day - 1;
