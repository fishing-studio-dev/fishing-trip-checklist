# 第5期の作業手順（Opus が作成・Sonnet が実行）— マップの刷新（五島〜壱岐）

要望と影響は `docs/REQUIREMENTS_R5.md`、調査と出典は `docs/RESEARCH_R5.md`。
試作は `docs/r5/terrain5-prototype.mjs`（Opus が書いて動作を確かめたコード）、絵は `docs/r5/seabed-new.png`（新）・`seabed-old.png`（旧）。

## 決めたこと（段0）

1. **縮尺と範囲は今のまま**（24km×36km、港 (1500, 85)、小型和船は y 3000 まで、中型漁船は全域）。
   - 理由：収支・航海時間・速さを調整した直後。範囲を広げると、全部の釣り合いをやり直すことになる。実際の約100kmの海を、特徴を残して縮める。
2. **名前のある既存の漁場は同じ座標に残す**（北の瀬・西の根・沖の瀬・西の大瀬・東の曽根・北の島・島の瀬・沖の深場・七つ曽根・沖の大島・北の端の瀬・北東の深場・南西の浅瀬・東と中央の漁礁群、小さな根・漁礁の全部）。
   - 理由：序盤の台本・仲間の話・印・日誌・試験の多くが、これらの座標に結びついている。地形の「間」を作り込んで、単調さを解消する。
   - 港の周り（x −600〜3600、y 4800 まで）は、起伏を35%に抑える（はじめての海を変えすぎない）。
3. **地形の作り方**：今の式（沖への傾斜＋名前のある瀬）に、次を足す。
   - 島の列（五島）と東の大島（壱岐）。
   - 灘の谷（五島海底谷）。
   - 西の端の棚の縁（五島西沖）。
   - 堆8つ、東の大島のまわりの岩の台地。
   - 3段の起伏：広いうねり・岩の尾根と溝・砂の波。
   - 東の駆け上がりの段差は y 3800〜5200 で消す（北へ続く壁をなくす）。
   - 計算は、1kmの区画ごとに50m間隔で求めて覚え（必要になった区画だけ）、間は直線で補う。細かい凹凸と砂の波は、その場で足す（速さのため）。
4. **海流は場所で変える**：潮の強さと向きを場所ごとに（瀬戸で最大2.4倍、浅い所で速く、瀬戸では瀬戸の向きに）。沖ほど強い北東向きの背景の流れ（対馬暖流、季節で0.8〜1.25倍）を足す。
5. **魚と漁法**：新しい地形に、魚の付き場を足す（下の表）。今ある表の項目は、座標も中身も変えない。新しい項目を末尾に足すだけ。
6. **セーブ**：`SAVE_SCHEMA` を 13 にする。自分の水深図（`bathy`）は、新しい地形と合わないので `bathyR4` に移して残し（消さない）、新しい水深図は空から始める。印・日誌はそのまま。
7. **既存の日の答えが変わること**を受け入れる。
   - 理由：海底の深さが変わると、群れの深さ・潮の速さが変わる。
   - 第4期の `tests/fixtures/round4-baseline.json` は、段3の終わりに作り直す（決めに記録する）。

## 段ごとの担当

| 段 | 中身 | モデル | 思考量 |
| --- | --- | --- | --- |
| 0 | 調査と計画 | Opus 5.5 | high（済） |
| 1 | 新しい海底（地形・島・名前・海図・3D） | Sonnet 5.5 | high |
| 2 | 場所で変わる海流 | Sonnet 5.5 | high |
| 3 | 魚と漁法の付き場・情報 | Sonnet 5.5 | high |
| 4 | セーブの移行（版13）・試験の総点検 | Sonnet 5.5 | medium |
| 5 | 収支の測り直し・記録・公開 | Sonnet 5.5 | medium |

## 全段に共通の決まり

- 作業の場所とコマンドは `game/` から。段の終わりにそろえるもの：
  - `npm run lint` と `npm test` が全部通る。
  - 画面を触った段は、`npm run build:page` → `npm run e2e -- --trace off` と `node tests/e2e/mobile.cjs --trace off` も全部通る。
  - 1段＝1コミット（末尾に Co-Authored-By と Claude-Session の2行）。`git push -u origin ccr-54e180b6-f3sg4p`（`-q` を付けるとフックが誤検知するので付けない）。
  - `docs/STATUS.md` の作業記録に1行、決めたことを `docs/DECISIONS.md` に（C230〜）。
- **既存の試験が地形の変化で落ちたとき**の直し方：
  1. 試験の意図（「浅い」「岩場」「群れの上で釣れる」など）が新しい地形でも成り立つなら、期待値（数値）だけを新しい値に直す。
  2. 成り立たないなら、同じ意図が成り立つ近くの場所に座標を移す。移した理由を試験のコメントに1行書く。
  3. どちらも決められないときは止めて、末尾の「未決事項」に書く。
- 速さを落とさない：`node` で 1800ゲーム秒の一本釣り（`docs/VALIDATION.md` の「重さの調査」と同じ方法）を測り、3.0秒→4.5秒以内に収める。超えたら止めて未決事項に書く。

---

## 段1：新しい海底（Sonnet 5.5・high）

### 1-1 地形の式（`src/core/sea.js`）

**試作の取り込み。** `docs/r5/terrain5-prototype.mjs` の中身を、`sea.js` に取り込む。

- `vn`・`fbm`・`ridged`・`ISLANDS`・`islandDist`・`islandDistAll`・`VALLEY`・`distPoly`・`BANKS`・`bankRelief`・`depth5` の本体。
- 試作は `sea.js` を import しているが、取り込み後は同じファイルの関数を直接使う。
- `depth5` を `macroDepthAt(x, y)` という名前の内部関数にする。ただし次の2つを外して `fineRelief` に移す。
  - 最後の「砂の波」（`0.9 * (1 - rock) * Math.sin(...)`）の行。
  - 島の岸の `ridged(x / 420, ...)` の行。
- `macroDepthAt` は `{ d, rock }` を返す（`rock` は0〜1の岩らしさ）。

**区画の記憶（新しく書く）。**

```js
// 海底を1kmの区画ごとに、50m間隔で求めて覚える（必要になった区画だけ）。間は直線で補う。
const TILE_M = 1000;
const STEP_M = 50;
const N = TILE_M / STEP_M + 1; // 21 x 21 の点
const tiles = new Map();
function tileOf(ti, tj) {
  const key = ti * 4096 + tj;
  let t = tiles.get(key);
  if (!t) {
    t = { d: new Float32Array(N * N), rock: new Float32Array(N * N) };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const m = macroDepthAt(ti * TILE_M + i * STEP_M, tj * TILE_M + j * STEP_M);
      t.d[j * N + i] = m.d;
      t.rock[j * N + i] = m.rock;
    }
    tiles.set(key, t);
  }
  return t;
}
function macroCached(x, y) {
  const ti = Math.floor(x / TILE_M), tj = Math.floor(y / TILE_M);
  const t = tileOf(ti, tj);
  const fx = (x - ti * TILE_M) / STEP_M, fy = (y - tj * TILE_M) / STEP_M;
  const i = Math.min(N - 2, Math.floor(fx)), j = Math.min(N - 2, Math.floor(fy));
  const u = fx - i, v = fy - j, k = j * N + i;
  const lerp = (a) => (a[k] * (1 - u) + a[k + 1] * u) * (1 - v) + (a[k + N] * (1 - u) + a[k + N + 1] * u) * v;
  return { d: lerp(t.d), rock: lerp(t.rock) };
}
```

**`baseDepthAt(x, y)` を置き換える。**
- 陸なら0（`isLand`）。
- そうでなければ、`macroCached` の `d` に `fineRelief(x, y, rock)`（砂の波＋岸の尾根）を足し、`Math.max(1.5, ...)`。
- 陸の点を区画の補間に混ぜないよう、`macroDepthAt` は陸の点で「最寄りの海の値」ではなく `2`（浅い）を返す。岸の50mがなだらかになる程度で、問題はない。

**陸と岩。**
- `isLand(x, y)`：`y < coastY(x) || islandDistAll(x, y) < 0`。今の `islandDist`・`bigIslandDist` は `ISLANDS` に置き換えて消す。北の島・沖の大島も `ISLANDS` に入っている。
- `bottomIsRocky(x, y)`：`macroCached(x, y).rock > 0.5 || !!structureAt(x, y)`。今の個別の判定（瀬の gauss2 など）を置き換える。名前のある瀬は `rock` が高くなるよう、`macroDepthAt` の `rock` に「名前のある瀬の上（`g2 > 0.3`）」を足す。

**海図の印刷用。**
- 海図の静止図（`buildStaticMap`）と `nearStatic` は `baseDepthAt` を使う。区画を全部作るので、初回に約1〜2秒かかる。
- 起動の重さを避けるため、`buildStaticMap` は最初の描画のあと（`requestIdleCallback` か `setTimeout(…, 0)`）に作る。作るまでは単色の海を描く。

### 1-2 名前（`areaNameAt`・`CHART_LABELS`・`FEATURES`）

- 新しい場所を足す。`areaNameAt` では、今の判定より前（「陸」「港前」の後）に、この順で判定する。

| 名前 | 判定 | ラベルの座標 |
| --- | --- | --- |
| 大瀬戸 | (−7900, 12600) から 1300m 以内 | (−7900, 12600) |
| 北瀬戸 | (−6700, 19000) から 1200m 以内 | (−6700, 19000) |
| 西の大島 | 西の大島の岸から 2500m 以内（`islandDist`） | (−8400, 8800) |
| 中の島 | 中の島の岸から 1800m 以内 | (−7200, 15900) |
| 北の小島 | 北の小島の岸から 1500m 以内 | (−6200, 21700) |
| 東の大島 | 東の大島の岸から 4000m 以内 | (10400, 16200) |
| 一の堆・二の堆・三の堆・西の堆・灘の曽根・瀬戸の曽根・大島西の曽根・北東の曽根 | 各 `BANKS` の中心から `1.6 × rx` 以内 | 各中心 |
| 灘の谷 | `distPoly(x, y, VALLEY) < 1200` | (1200, 20600) |
| 西沖 | x < −9000（ほかに当たらないとき） | (−9800, 24000) |

- 今の「北東の深場」は谷の一部だが、名前は残す（谷より先に判定する）。
- 試験：各名前の座標で `areaNameAt` がその名前を返す。

### 1-3 画面

| 場所 | 変えること |
| --- | --- |
| 3D（`src/ui/scene3d.js`） | `addIsland` を `ISLANDS` 全部に回す。丘の高さ：大きな島（rx ≥ 2000）は260、ほかは今の式（160〜200）。島の形の式は `islandDist` と同じにする（`axisDeg`・`rx`・`ry`・波打つ岸）。 |
| 全域の水深図 | そのままで動く（`depthAt` を使う）。 |
| 手引き「海域と漁場」 | 新しい場所の表を足す（段3の魚の傾向と一緒に、段3で）。 |

### 1-4 試験（`tests/round5.test.js` を作る）

1. 起伏：港の周り以外の海で、50m離れた2点の水深の差の平均が1.1m以上（今は約0.7m）。
2. 東の駆け上がりの壁がない：x 2300 と 2600 の水深の差が、y 8000〜18000 のどこでも5m未満。
3. 水深の目安（範囲で確かめる）：

| 場所 | 座標 | 水深 |
| --- | --- | --- |
| 大瀬戸 | (−7700, 13000) | 15〜40m |
| 東の大島の台地 | (6000, 16000) | 25〜55m |
| 灘の谷 | (1200, 20600) | 140〜190m |
| 西沖 | (−10300, 20000) | 160〜200m |
| 一の堆 | (−3000, 23500) | 55〜80m |
| 港の周り | (1500, 2000) | 44〜50m |

4. 陸：6つの島の中心が陸。島の岸から600mの所は海で水深60m未満。
5. 速さ：`depthAt` 10万回が、区画を作り終えたあとで0.3秒以内。
6. 既存の名前（北の瀬・西の根・沖の瀬・七つ曽根・沖の大島など）の中心で、今までどおりの名前が返る。

落ちた既存の試験は「共通の決まり」で直す。多くは水深の期待値と、第4期の基準ファイル（`round4-baseline.json`）。基準ファイルは、段1の終わりに一度作り直し（地形が変わったため、と DECISIONS に書く）、段3で魚の付き場を足したあともう一度作り直す。

---

## 段2：場所で変わる海流（Sonnet 5.5・high）

### 2-1 流れの場（`src/core/sea.js`）

```js
// 潮の強さの倍率と向き（場所ごと）、対馬暖流（背景の北東の流れ）
const STRAITS = [
  // 島の列を横切る瀬戸：流れは瀬戸に沿って東南東⇔西北西
  { id: 'oseto', x: -7900, y: 12600, r: 1500, k: 2.4, axisDeg: 100 },
  { id: 'kitaseto', x: -6700, y: 19000, r: 1400, k: 2.0, axisDeg: 95 },
];
export function flowAt(x, y) {
  const base = (40 * Math.PI) / 180;
  let k = 1;
  let axis = base;
  for (const st of STRAITS) {
    const w = Math.exp(-((x - st.x) ** 2 + (y - st.y) ** 2) / (st.r * st.r));
    k += (st.k - 1) * w;
    axis += (((st.axisDeg * Math.PI) / 180) - base) * w;
  }
  const d = baseDepthAt(x, y) || 1.5;
  k *= Math.max(0.85, Math.min(1.6, Math.sqrt(90 / Math.max(15, d)))); // faster over shallow ground
  const s = y - coastY(x);
  const near = Math.max(0, Math.min(1, islandDistAll(x, y) / 3000));
  const kuro = 0.16 * Math.max(0, Math.min(1, (s - 2000) / 7000)) * (0.4 + 0.6 * near); // 対馬暖流: weak near the shore and in the islands' lee
  return { k, axis, kuro };
}
```

- `flowAt` も区画の記憶と同じやり方で、500m間隔で覚える（`flowTiles`）。
- 季節の倍率 `KURO_SEASON = [1.0, 1.25, 1.15, 0.8]`（春夏秋冬）を `data.js` に置く。

### 2-2 `currentAt(cond, t, x = PORT.dock.x, y = PORT.dock.y + 1500)`

```js
const f = flowAt(x, y);
const s = cond.tideAmp * Math.sin(phase) * f.k;
const kuro = f.kuro * (KURO_SEASON[cond.seasonIndex ?? 0] ?? 1);
return { x: Math.sin(f.axis) * s + 0.03 + Math.sin(0.79) * kuro, y: Math.cos(f.axis) * s + Math.cos(0.79) * kuro };
```

- `makeDayConditions` に `seasonIndex` を足す（`calendarOf(day).seasonIndex`）。
- 呼び出しの直し方：

| 場所 | 渡す位置 |
| --- | --- |
| 船の流され方（`boat.js`・`voyage.js` の `currentAt`） | 船の位置 |
| `tidePhase(cond, t, x, y)` | 速さ（`speed`）に使う位置。`activityAt` は群れの `holdTo` か `a`。`baitShapeAt` は群れの `holdTo` か `a` |
| 潮表（`world.js` の `s.tide`） | `createWorld` で `s.tide = { hw, amp: cond.tideAmp * flowAt(h.x, h.y).k, axis: flowAt(h.x, h.y).axis }`。`h = s.holdTo` |
| 海の上の「潮」の表示・タイドグラフの速さ | 船の位置 |
| 仲間の話（`reports.js`） | 話の場所（`anchor`） |
| 曳縄・延縄 | 船の位置／縄の中ほど |

- **潮止まりの意味**：背景の流れがあるので、沖では潮止まりでも流れが0にならない。`tidePhase` の `slack`・`running` は今までどおり潮の位相から決め、`speed` だけが場所の流れになる。

### 2-3 試験（`tests/round5.test.js` に足す）

1. 大瀬戸の真ん中の潮の速さは、港の沖（1500, 2500）の2倍以上（同じ時刻・潮の効いている時）。
2. 沖（−4000, 25000）の潮止まりの流れは0.08m/s以上で、北東向き（x>0・y>0）。港の沖の潮止まりは0.06m/s未満。
3. 夏は冬より、沖の背景の流れが強い。
4. 大瀬戸の真ん中では、潮の流れの向きが瀬戸の向き（100°、または逆向きの280°）に近い（±15°）。背景の流れを除いた潮の成分で確かめる。
5. 船は、大瀬戸で港の沖より速く流される（同じ時間で流れた距離が1.5倍以上）。

---

## 段3：魚と漁法の付き場・情報（Sonnet 5.5・high）

### 3-1 HOLDS（`src/core/season.js`・末尾に足す）

- `BANKS` の8つ全部を、潮表の付き場にする。
- id は BANKS の id。area は名前。座標は中心。face は `Math.round(Math.min(rx, ry) * 0.8)`。

### 3-2 表に足す項目（すべて末尾・`far: true`）

seasons は（春, 夏, 秋, 冬）。

| 表 | id | 場所（hold／座標） | 主な値 | seasons |
| --- | --- | --- | --- | --- |
| HABITATS | seto_aji | setoSone | weight 1.1・big 0.45・rich 1.8 | .8, 1, 1, .5 |
| HABITATS | iki_aji | ikiNishi | weight 1.2・big 0.4・rich 1.7 | .7, 1, 1, .6 |
| HABITATS | dai1_aji | dai1 | weight 1.0・big 0.5・rich 1.8 | .5, .7, 1, .5 |
| BLUE_GROUNDS | seto_b | setoSone | spread 250・rich 2.2・fastTide | 1, .7, 1, .9 |
| BLUE_GROUNDS | kitaseto_b | (−6700, 19000)・hold なし | spread 400・rich 1.8・fastTide | 1, .6, .9, 1 |
| BLUE_GROUNDS | nishiTai_b | nishiTai | spread 300・rich 2.0 | .8, .5, 1, 1 |
| BLUE_GROUNDS | dai2_b | dai2 | spread 300・rich 1.8 | .9, .6, 1, 1 |
| BLUE_GROUNDS | kitaSone_b | kitaSone | spread 300・rich 2.0 | .7, .5, .9, 1 |
| REEF_BAIT | setoSone, dai1, dai2, nishiTai, ikiNishi, kitaSone | | | |
| ROCK_GROUNDS | gotoS_rock | 西の大島、(−6500, 7600) | sigmaH 500・カサゴ[12,24]・アカハタ[6,14]・キジハタ[4,10]・オオモンハタ[3,8]・クエ[1,3] | .9, 1, 1, .7 |
| ROCK_GROUNDS | iki_rock | 東の大島、(7600, 14800) | sigmaH 700・カサゴ[14,26]・キジハタ[5,12]・アカハタ[6,14]・オオモンハタ[4,9]・アラ[1,3] | .8, 1, 1, .8 |
| ROCK_GROUNDS | gotoN_rock | 北の小島、(−6200, 20300) | sigmaH 400・オオモンハタ[3,8]・アラ[2,5]・クエ[1,3] | .8, .9, 1, 1 |
| ISAKI_GROUNDS | iki_top | ikiNishi | spread 120・weight 1.3 | .9, 1, .5, .2 |
| ISAKI_GROUNDS | seto_top | setoSone | spread 100・weight 1.2 | .9, 1, .5, .2 |
| MADAI_GROUNDS | iki_flat | 東の大島、(7000, 20500) | spread 900・weight 1.0・big 0.3 | 1, .7, 1, .7 |
| MADAI_GROUNDS | nada_madai | 灘の曽根、(4200, 6600)・hold nadaSone・recenter: false | spread 700・weight 0.9 | 1, .8, 1, .7 |
| SQUID_GROUNDS | nada_tani | 灘の谷、(1200, 20600) | spread 1800 | .7, 1, .8, 1 |
| SQUID_GROUNDS | iki_oki | 東の大島の北、(10300, 23000) | spread 2000 | .6, 1, .9, .6 |
| AMADAI_GROUNDS | tani_mud_n | 灘の谷、(4600, 23300) | アカアマダイ・spread 900・n [100, 200] | .8, .6, 1, 1 |

- `SAWARA_ZONES`・`MASABA_ZONES`・`SHIIRA_LINES`・`YOKOWA_ZONES` は変えない（添字で選ぶので、足すと既存の日が変わる）。
- 根魚の小さな構造物（`STRUCTURES`）を足す（id `s5-`、末尾）：
  - 東の大島の台地のこぼれ瀬12（r 30、h 8）：(6500+700i, 13500+1500j)、i=0..3、j=0..2。陸に当たるものは除く。
  - 大瀬戸の大きな根3（r 50、h 22）：(−7300, 12100)・(−8400, 13200)・(−6800, 13400)。
  - 北瀬戸の大きな根2（r 50、h 24）：(−6300, 18700)・(−7100, 19400)。
  - 陸か水深8m未満に当たるものは、その点を北へ200mずつずらして置く（試験で確かめる）。

### 3-3 情報（`src/core/knowledge.js`・`reports.js`・`manual.js`）

GROUNDS に足す地名：

| 漁法 | 足す地名 |
| --- | --- |
| 一本釣り | 大瀬戸・東の大島・一の堆 |
| 根魚釣り | 西の大島・東の大島・北の小島・大瀬戸 |
| 泳がせ・ジギング・落とし込み | 大瀬戸・北瀬戸・西の堆・二の堆・北東の曽根 |
| 延縄 | 東の大島・灘の曽根 |
| イカ | 灘の谷・東の大島 |

FAR_NOTE（「一般的な目安」と書く）：

| 地名 | 文 |
| --- | --- |
| 大瀬戸 | 島と島の間の瀬戸。潮が速く、ヒラマサ・ブリが付く |
| 北瀬戸 | 大瀬戸より広い瀬戸。潮が速い |
| 東の大島 | 島のまわりは30〜60mの岩の多い台地。アジ・イサキ・マダイ・根魚、夏の夜はケンサキイカ |
| 灘の谷 | 谷底150m以上の深い谷。イカとアカアマダイ |
| 西の堆・二の堆・北東の曽根 | 沖の堆。冬の寒ブリ |
| 西沖 | 棚の縁。潮目ができ、回遊魚が通る |

- 手引き「海域と漁場」：場所の表を書き換える。新しい場所を足し、地形の絵の説明（島の列・瀬戸・台地・谷・堆）を3行。
- 試験：各新しい地名が候補の対象（GROUNDS）に入り、手引きに出る。

### 3-4 基準ファイルの作り直し

- `tests/fixtures/round4-baseline.json` を作り直す（作り方は第4期の段1と同じ）。
- 試験名を「第5期の海の群れが変わらない」に変える。
- DECISIONS に「第5期で地形が変わり、既存の日の群れの深さ・潮が変わったため作り直した」と書く。

---

## 段4：セーブの移行（版13）・試験の総点検（Sonnet 5.5・medium）

- `src/core/profile.js`：`SAVE_SCHEMA = 13`、`migrateProfile12to13(p)` を足す。
  - `p.bathyR4 = p.bathy`（`tiles` が空でなければ）
  - `p.bathy = emptyBathy()`
  - ほかは変えない
- `save.js` の移行の連なりに入れる。移行前のデータは、今までどおり `pre-migration` に残る。
- 試験：
  - 版12のセーブ（`tests/` の版12の作り方を使う）を読むと、`bathyR4` に元の水深図が残り、`bathy` は空。
  - 印・日誌・資金は同じ。
  - `validateProfile` が通る。
- 港の画面：版13への移行をしたセーブを最初に開いたとき、1回だけ知らせる（`app.notice`）。
  - 文：「海図が新しくなりました。前の自分の水深図は保存してありますが、新しい海とは合わないので表示しません。印と日誌はそのままです。」
- 試遊用セーブ（`src/ui/playtestSave.js`）：`tests/e2e/fixtures/make-rich-save.mjs` で作り直す（版13）。
- 全部の試験と e2e を通す。地形の変化で落ちたものは「共通の決まり」で直す。

---

## 段5：収支の測り直し・記録・公開（Sonnet 5.5・medium）

1. 収支：`node tools/econone.mjs <漁法> 6,26,41,56 1` を8漁法（小型和船）で。中型漁船＋甲板員でイカと落とし込み。
   - 第4期の値（VALIDATION「第4期 段5」）と比べる。
   - どれかが半分未満か2倍超に変わったら、止めて未決事項に書く（値段は変えない）。
2. 画面写真で確かめる：
   - 全域の水深図（西の島の列・東の大島・谷・堆）。
   - 大瀬戸の3D（両側に島）。
   - 拡大海図。
3. 記録：DECISIONS（C230〜）、STATUS、VALIDATION（各段の試験の数、起伏の測定、速さ）。
4. 公開：`npm run build:page` → `dist/ryoshi-game.html` を scratchpad の `publish/ryoshi-game.html` へコピー → `https://claude.ai/artifact/Lc8UNWGpvdxYXdQuThEnwJ` へ公開。
5. 返事で、次の作業を示す（人の試遊。直す所が出たら Opus で計画）。

---

## 段1で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次のとおり。
  - 区画の記憶は、名前のある第4期の瀬を含めた全部の項を入れた（試作と同じ）。砂の波と細かい波（`sin(x/37)…`）だけを、その場で足す。
  - 最深を200mで頭打ちにした（谷と旧い深場が重なる所が250mになったため）。
  - 地名の判定は、堆を島より先に判定する（瀬戸の曽根・大島西の曽根が島の名前になるため）。
  - 第4期の基準ファイル（`round4-baseline.json`）は、群れの数・位置・広がりしか見ないため、段1では作り直す必要がなかった（段3で魚の付き場を足したあと、必要なら作り直す）。
  - 海図の静止図は、起動後に描く（区画を作るのに約1秒かかるため）。

## 段2で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次のとおり。
  - `tidePhase(cond, t, x, y)` は、潮止まり・動き始めなどの区分を日の潮のままにし、`speed` だけ場所の流れにした（区分まで場所で変えると、潮表・食いの時間帯が場所ごとにずれるため）。
  - 群れの潮表は、`createWorld` で付き場（`holdTo`）の場所の強さと向きを持たせた。食いの区分は、付き場（なければ群れの出発点 `a`）の位置で求める。
  - 潮目（`surface.js`）は、線ごとに中心の流れを求める。
  - 予報の潮の文は、場所を渡さない（港の沖の値）まま。
  - 速さは、テストの一本釣りで1800ゲーム秒が約0.5秒（北の瀬の測り方では測り直していない）。

## 段3で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次のとおり。
  - 魚の場所を置き直した：`gotoS_rock` は (−6500, 7600) が水深4m（島の岸の浅い縁）なので (−6200, 7200)（水深18m）へ、`gotoN_rock` は (−6200, 20300) の名前が「中の島」になるので (−5200, 22200)（水深15m・「北の小島」）へ。
  - 小さな根：東の大島の台地のこぼれ瀬12のうち、島の岸に当たる5つ（(7900,15000)・(7900,16500)・(8600,13500・15000・16500)）は、北へ200mずつずらすと岸辺へ3km近く動いてしまうので置かず、7つにした。大きな根は、頂を水深8m以下にしないよう高さを `h = min(h, 水深−8)` に下げた（大瀬戸の根3は h 10・9・16、北瀬戸の根2は h 6・24）。大瀬戸の (−7300, 12100) は水深6.5mで高さが取れないので (−7100, 12600) へ。合計12基。
  - 基準ファイル（`round4-baseline.json`）は作り直さなかった：表を末尾に足しただけで、既存の日の群れは変わらず、試験が直さずに通ったため（旧い基準のまま「前の海の群れが変わらない」を守れる）。
  - 試験の直し4件（上のVALIDATION参照）。
  - 計画にない遠い場所の説明を足した：一の堆・灘の曽根・西の大島・北の小島（候補の対象に入れた名前に説明がないため）。
  - `SQUID_GROUNDS` の2つには `far: true` を付けなかった（イカの表は `far` を使わない）。

## 段4で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次のとおり。
  - 版12以前のセーブで海の上にいた航海は、再開しないで中断扱いにした（古い海の船位置・魚の群れ・水深の記録が新しい海と合わないため）。計画にはないが、同じ趣旨（古い海のものを新しい海に混ぜない）。
  - 知らせは、最初の1回に出して、すぐ版13で保存し直す（保存し直さないと、開くたびに出るため）。ファイルから読み込んだ古いセーブにも出す。
  - 試験の総点検：段1〜3で直した試験のほかは、版12までの移行を手でつなぐ5ファイルに12→13を足しただけ。

## 段5で実際にやったこと（Sonnet・記録）

- 収支の測り直しと比較は `docs/VALIDATION.md` の「第5期 段5」。画面写真は `docs/r5/map-all-final.jpg`・`sea-oseto.jpg`・`sea-kitaseto.jpg`・`sea-iki.jpg`（計画の「全域・大瀬戸の3D・拡大海図」のうち、拡大海図は段1の写真と同じ画面なので撮り直していない）。
- 公開ページを更新した。

## 未決事項

1. **中型漁船＋甲板員の落とし込みの収支が、第4期の値の0.34倍**（30,787G。第4期は91,186G。段5の基準「半分未満」に当たる）。値段は変えていない。
   - 日ごとに見ると、前の海（段0のコミット）と今で、26・41・56日目はほぼ同じで、6日目だけ違う（前の海 246,089G、今 8,780G）。第4期の平均も大漁の日が1日あった値だった。大物が当たる日の差で、海のせいとは言い切れない。
   - 決めてほしいこと：(a) このまま（ボットの4日平均は大漁の日に左右される、として受け入れる）か、(b) 測る日を増やして（例：10日以上）平均を取り直すか、(c) 新しい海の落とし込みの場所（大瀬戸・堆の潮表など）をボットに回らせて測るか。
   - 小型和船の落とし込みは10,267G（第4期9,798G）で変わらない。
