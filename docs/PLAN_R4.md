# 第4期の作業手順（Opus が作成・Sonnet が実行）

要望・決定・調査は `docs/REQUIREMENTS_R4.md` にある。この文書の通りに、上の段から順に1段ずつ進める。

## 全段に共通の決まり

- ファイルの場所はリポジトリの `game/` から数える。コマンドも `game/` で動かす。
- 1段の終わりに、次をそろえる。
  - `npm run lint` と `npm test` が全部通る。
  - 画面を変えた段は、`npm run build:page` → `npm run e2e -- --trace off` と `node tests/e2e/mobile.cjs --trace off` も全部通る。
  - 1段＝1コミット（末尾に Co-Authored-By と Claude-Session の2行）。ブランチ `ccr-54e180b6-f3sg4p` にプッシュする。
  - `docs/STATUS.md` の作業記録に1行足す。
  - 返事の最後に、次の段とそのモデル・思考量を書く。
- CLAUDE.md の固定方針を守る。
  - 魚・地形は（シード, 日, 時刻）の純関数にする。画面からは乱数を使わない。
  - 今ある表（HABITATS・BLUE_GROUNDS・ROCK_GROUNDS・ISAKI_GROUNDS・MADAI_GROUNDS・SQUID_GROUNDS・AMADAI_GROUNDS・REEF_BAIT・STRUCTURES・HOLDS）の途中に項目を入れない。必ず末尾に足す。
  - セーブの形を変えたら SAVE_SCHEMA を上げ、移行を足す（この計画では形を変えない見込み）。
- 計画で決まっていないことに出会ったとき、または同じ失敗を2回したときは止める。
  - この文書の末尾の「未決事項」に書き、コミットする。
  - ユーザーに「Opus（high）に切り替えて」と伝える。
- 試験の新しいファイルは `tests/round4.test.js`。段ごとに `test(...)` を足していく。

## 段ごとの担当

| 段 | モデル | 思考量 |
| --- | --- | --- |
| 0 調査と仕様の確定 | Opus 5.5 | high（済） |
| 1 マップの拡大と作り込み | Sonnet 5.5 | high |
| 2 棚の設定 | Sonnet 5.5 | medium |
| 3 ベイトの形と落とし込みの反応 | Sonnet 5.5 | high |
| 4 魚探反応を20種以上に | Sonnet 5.5 | medium |
| 5 仕上げ（測定・記録・公開） | Sonnet 5.5 | medium |

---

## 段1：マップの拡大と作り込み（Sonnet 5.5・high）

### 1-1 海域

- `src/core/data.js`：`AREA` を `{ X0: -10500, W: 24000, H: 36000 }` にする。
- `src/core/bathy.js` の NX・NY・I0 は AREA から自動で決まる。変更は要らない。
- `src/core/sea.js` `baseDepthAt` の、沖へ深くなる式を次に置き換える（s は岸からの距離）。

```js
let d = 3 + 22 * (1 - Math.exp(-s / 700)) + 0.012 * Math.min(s, 5000)
  + 32 * (1 - Math.exp(-Math.max(0, s - 5000) / 5000))
  + 20 * (1 - Math.exp(-Math.max(0, s - 18000) / 8000));
```

- 確かめ：
  - (1500, 30000) の水深が 120〜140m になる。
  - 今の海（y < 18000）の水深は、0.5m 以上変わらない。最後の項は s ≤ 18000 で 0 なので、変わらないはず。

### 1-2 地形（`src/core/sea.js`）

FEATURES に次を足す（今の項目は残す）。

```js
nanatsu: { name: '七つ曽根', x: 2000, y: 27000, len: 4650, wid: 1850, axisDeg: 20, h: 55 }, // 七里ヶ曽根を手本（長さ約9.3km・幅約3.7km・北北東〜南南西）
ooshima: { name: '沖の大島', x: -5000, y: 30000, r: 1200 },   // 島（陸）
hokutanSe: { name: '北の端の瀬', x: 8000, y: 33500, r: 600, h: 85 },
hokutoFuka: { name: '北東の深場', x: 9000, y: 26000, rx: 2000, ry: 5000, h: -60 }, // 南北に長い溝
nanseiAsase: { name: '南西の浅瀬', x: -7500, y: 3000 },        // 浅い岩礁（小さな瀬は STRUCTURES に置く）
higashiGyosho: { name: '東の漁礁群', x: 9000, y: 5000 },
chuoGyosho: { name: '中央の漁礁群', x: 0, y: 11000 },
```

**七つ曽根の形。** 軸は北から東へ 20°（北北東）。u を軸に沿う距離、v を軸に直角な距離とする。

```js
const a = (20 * Math.PI) / 180; // 軸の向き（北から東へ）
const dx = x - 2000, dy = y - 27000;
const u = dx * Math.sin(a) + dy * Math.cos(a);   // 軸方向
const v = dx * Math.cos(a) - dy * Math.sin(a);   // 直角方向
const ridge = 55 * Math.exp(-Math.pow(u / 4650, 4) - Math.pow(v / 1850, 2));
let peaks = 0;
for (const [pu, pv, pr, ph] of NANATSU_PEAKS) peaks += ph * Math.exp(-((u - pu) ** 2 + (v - pv) ** 2) / (pr * pr));
d -= (ridge + peaks) * (1 + 0.08 * Math.sin(x / 19) * Math.sin(y / 23));
```

NANATSU_PEAKS（u, v, 半径r, 高さh）を export する。

```js
export const NANATSU_PEAKS = [
  [-3900, 200, 300, 12], [-2600, -300, 380, 18], [-1300, 250, 420, 22],
  [0, -150, 450, 20], [1300, 300, 350, 16], [2600, -250, 320, 14], [3900, 100, 260, 10],
];
```

いちばん浅い頂（3番目、u −1300）が 40〜48m になること。浅すぎたら ridge の 55 を、深すぎたら h を、5ずつ直す。

**ほかの地形（baseDepthAt の中で）。**
- 北の端の瀬：`d -= 85 * gauss2(x, y, hokutanSe)`（頂上 40〜50m）。
- 北東の深場：`d -= h * Math.exp(-((x-9000)/2000)**2 - ((y-26000)/5000)**2)`。h は −60 なので深くなる。
- 沖の大島：`islandDist` と同じ作りの関数 `bigIslandDist`（半径 1200、ゆらぎ 0.12・0.06）を作る。
  - `isLand` は、この島の内側でも true を返す。
  - 島から 2500m 以内は、`d = Math.min(d, 2 + Math.max(0, dist) * 0.04)`。

**岩場の判定（`bottomIsRocky`）。** 次の場所でも true にする。
- 七つ曽根の `ridge + peaks > 25`
- 北の端の瀬の gauss2 > 0.3
- 沖の大島から 300m 以内

**地名（`areaNameAt`）。** 今の判定より前（ただし「陸」「港前」の後）に、次の順で足す。

| 条件 | 地名 |
| --- | --- |
| \|u\| < 5600 かつ \|v\| < 2600 | 七つ曽根 |
| bigIslandDist < 2000 | 沖の大島 |
| 北の端の瀬から 1200m 以内 | 北の端の瀬 |
| 北東の深場の楕円（rx 2600・ry 6000）の内側 | 北東の深場 |
| (−7500, 3000) から 2200m 以内 | 南西の浅瀬 |
| (9000, 5000) から 1500m 以内 | 東の漁礁群 |
| (0, 11000) から 1200m 以内 | 中央の漁礁群 |

- CHART_LABELS にも同じ地名を足す。座標は中心。

**小さな構造物（STRUCTURES の末尾に足す）。**
- id は `s4-` で始める。kind は今のものと同じ（`koboreze`・`ne`・`gyosho`）。
- 南西の浅瀬（こぼれ瀬10、r 30〜60、h 6〜12）：
  - (−8200,2600,45,10)
  - (−7900,3300,38,8)
  - (−7400,2400,55,12)
  - (−7100,3600,30,7)
  - (−6800,2900,42,9)
  - (−8400,3700,35,8)
  - (−7700,4100,50,11)
  - (−6500,3500,33,6)
  - (−8000,2100,40,9)
  - (−7200,4400,36,7)
- 東の漁礁群（漁礁12、r 18、h 6）：x を {8400, 8800, 9200, 9600}、y を {4500, 5000, 5500} として、全部の組み合わせ（12基）。
- 中央の漁礁群（漁礁8、r 20、h 7）：
  - (−600,10600)
  - (−200,10700)
  - (200,10600)
  - (600,10700)
  - (−600,11300)
  - (−200,11400)
  - (200,11300)
  - (600,11400)
- 七つ曽根の周り（大きな根6、r 45〜60、h 20〜26）：
  - (−400,23500,50,22)
  - (4300,24200,55,24)
  - (−800,29000,45,20)
  - (3600,30400,60,26)
  - (1200,26000,48,22)
  - (2900,27800,52,24)
- 七つ曽根の周り（こぼれ瀬8、r 25、h 8）：
  - (600,24500)
  - (3300,24600)
  - (300,27500)
  - (3700,27200)
  - (900,29800)
  - (2600,30200)
  - (−300,26200)
  - (4100,28600)
- 沖の大島の周り（大きな根4、r 50、h 24）。島の浅瀬（島から2500m以内は水深が浅くなる）に埋もれないよう、島の中心から2300mに置く（段1で Sonnet が直した）：
  - (−5000,27700)
  - (−2700,30000)
  - (−5000,32300)
  - (−7300,30000)
- 北の端の瀬の周り（大きな根2、r 55、h 25）：
  - (7300,33000)
  - (8700,34100)

**HOLDS（`src/core/season.js`）。** 末尾に足す。
- 七つ曽根の7つの頂：`nana0`〜`nana6`。
  - 座標は u・v から x・y へ戻す：`x = 2000 + u*sin(a) + v*cos(a)`、`y = 27000 + u*cos(a) − v*sin(a)`。
  - face は r×0.9。
- `ooshimaS`：沖の大島の南（−5000, 27700）、face 80。
- `hokutan`：北の端の瀬（8000, 33500）、face 470。

### 1-3 場所ごとの四季の傾向（`src/core/season.js`）

**仕組み。**

`groundSeason(seed, d, g)` を足して export する。

```js
// 場所ごとの季節の傾向（第4期）。傾向であって決まりではない：2割の日は外れる
export function groundSeason(seed, d, g) {
  if (!g.seasons) return 1;
  const s = calendarOf(d).season; // 'spring' | 'summer' | 'autumn' | 'winter'
  let k = g.seasons[s] ?? 1;
  const r = hashFloat(seed, keyOf(`gs:${g.id}`), d, 777);
  if (r < 0.1) k = 0;                  // いつもの魚がいない日
  else if (r < 0.2) k = Math.max(k, 0.9); // 季節外れでも来る日
  return k;
}
```

既存の作り（関数）で、`g.seasons` のある項目だけに次を掛ける。`seasons` のない今の項目は値 1 なので、何も変わらない。

| 関数 | 掛けるもの |
| --- | --- |
| `ajiFromEpisode` | 群れの数 n |
| `blueSchools` の BLUE_GROUNDS | 青物が出るかの判定の確率（`hashFloat(seed, zi, d, 503) < 0.45` の 0.45 側） |
| `reefSchools` の ROCK_GROUNDS | count |
| `isakiSchools` | n |
| `madaiSchools` | n |
| `squidSchools` | n |
| `amadaiSchools` | n |

**新しい項目（各表の末尾に足す）。**
- seasons の書き方は `{ spring, summer, autumn, winter }`。
- area は地名。far: true を付ける。

| 表 | id | 位置 | 主な値 | seasons（春,夏,秋,冬） |
| --- | --- | --- | --- | --- |
| HABITATS（アジ） | nana_n | 七つ曽根 nana2 の頂（hold nana2） | big 0.5, rich 2.0, weight 1.2 | 0.5, 0.6, 1, 0.4 |
| HABITATS | nana_s | nana5（hold nana5） | big 0.45, rich 1.8 | 0.5, 0.6, 1, 0.4 |
| HABITATS | ooshima | (−5000, 27700)（hold ooshimaS） | big 0.4, rich 1.5 | 0.6, 0.7, 1, 0.5 |
| BLUE_GROUNDS | nana_b1 | nana2（hold nana2） | spread 250, rich 2.0 | 1, 0.6, 1, 1 |
| BLUE_GROUNDS | nana_b2 | nana4（hold nana4） | spread 250, rich 2.0 | 1, 0.6, 1, 1 |
| BLUE_GROUNDS | ooshima_b | (−5000, 27700)（hold ooshimaS） | rich 1.6 | 0.9, 0.7, 1, 1 |
| BLUE_GROUNDS | hokutan_b | (8000, 33500)（hold hokutan） | rich 2.2 | 0.7, 0.4, 0.8, 1 |
| ROCK_GROUNDS | nana_rock | 七つ曽根の中心 | sigmaH 400、stock：カサゴ[8,16]・キジハタ[4,10]・オオモンハタ[4,9]・アラ[2,5]・クエ[1,4] | 1, 1, 1, 1 |
| ROCK_GROUNDS | nansei_rock | (−7500, 3000) | sigmaH 600、カサゴ[14,26]・アカハタ[8,16]・キジハタ[4,10] | 0.8, 1, 0.9, 0.6 |
| ROCK_GROUNDS | ooshima_rock | (−5000, 27700) | sigmaH 300、カサゴ[10,20]・キジハタ[4,9]・アカハタ[5,12]・クエ[0,3] | 0.9, 1, 1, 0.8 |
| ROCK_GROUNDS | chuo_rock | (0, 11000) | sigmaH 500、アラ[2,6]・クエ[1,3]・キジハタ[2,6] | 0.7, 0.6, 1, 1 |
| ISAKI_GROUNDS | nana_top | nana3（hold nana3） | spread 150, weight 1.3 | 0.9, 1, 0.5, 0.2 |
| ISAKI_GROUNDS | higashi_gyo | (9000, 5000) | spread 600, weight 1.0 | 0.8, 1, 0.5, 0.2 |
| MADAI_GROUNDS | higashi_gyo | (9000, 5000) | spread 700, weight 0.9 | 1, 0.7, 1, 0.6 |
| MADAI_GROUNDS | chuo_gyo | (0, 11000) | spread 600, weight 0.8 | 1, 0.8, 1, 0.8 |
| MADAI_GROUNDS | nana_madai | 七つ曽根の中心（hold nana3、recenter: false） | spread 1500, weight 1.0, big 0.35 | 1, 0.6, 0.9, 0.7 |
| SQUID_GROUNDS | hokuto | (9000, 26000) | spread 2500 | 0.6, 1, 0.7, 1 |
| AMADAI_GROUNDS | hokuto_mud | アカアマダイ、(9000, 24000) | spread 1500, n [120, 240] | 0.8, 0.6, 1, 1 |
| REEF_BAIT | nana2, nana4, ooshimaS, hokutan | | | |

- 潮の速い日（本作設定）：七つ曽根の BLUE_GROUNDS は、潮が速い日（tideAmp ≥ 0.25）は群れの数を 1.3 倍にする。

### 1-4 画面と候補

| ファイル | 変えること |
| --- | --- |
| `src/ui/chart.js` | `RES = 40`。`CHART_SPANS = [null, 12000, 6000, 3000, 1500, 600]`。 |
| `src/ui/main.js` | `chartSpanIdx` の既定を 2（6km）にする。 |
| `tests/e2e/mobile.cjs` | 拡大1回の後の期待値を `zoomed === 3` にする。 |
| `src/ui/scene3d.js` | 岸の形を x −12000〜15000 まで延ばす。沖の大島を、北の島と同じ作り（半径1200・山の高さ200）で足す。 |
| `src/core/knowledge.js` | GROUNDS に新しい地名を足す（下の表）。FAR_NOTE にも足す。 |

GROUNDS に足す地名：

| 漁法 | 足す地名 |
| --- | --- |
| 一本釣り | 七つ曽根・沖の大島 |
| 根魚釣り | 七つ曽根・南西の浅瀬・沖の大島・中央の漁礁群・東の漁礁群 |
| 泳がせ・ジギング・落とし込み | 七つ曽根・沖の大島・北の端の瀬 |
| 延縄 | 東の漁礁群・中央の漁礁群・七つ曽根 |
| イカ | 北東の深場 |

FAR_NOTE の文：

| 地名 | 文 |
| --- | --- |
| 七つ曽根 | 港から約27km。長さ9km余りの大きな瀬の連なりで、頂上は水深40m台。潮が速く、青物も根の大物も多いと言われる（一般的な目安）。中型漁船の全速で片道1時間ほど |
| 沖の大島 | 港から約30km。島回りの瀬と磯に、根魚と青物が付く（一般的な目安） |
| 北の端の瀬 | 港から約34km。いちばん遠い。冬の寒ブリの場所と言われる（一般的な目安） |
| 北東の深場 | 港から約27km、水深180m前後の溝。イカとアマダイ（一般的な目安） |
| 南西の浅瀬 | 港から西へ約9km。浅い岩礁が点在し、根魚が多い（一般的な目安） |
| 東の漁礁群 | 港から東へ約9km。人工漁礁の団地。漁礁ごとに魚の付き方が違う（一般的な目安） |
| 中央の漁礁群 | 港から約11km、水深100m前後の深い漁礁。大型の根魚（一般的な目安） |

- 手引き（`src/ui/manual.js`）に、章「海域と漁場」を足す。
  - 上の「場所ごとの四季の傾向」の表を、場所ごとの文で載せる（下の 1-5 の表と同じ）。
  - 最後に「傾向であって決まりではない。外れる日もある」と書く。

### 1-5 手引きに載せる、場所ごとの特徴

| 場所 | 春 | 夏 | 秋 | 冬 | ひとこと |
| --- | --- | --- | --- | --- | --- |
| 七つ曽根 | ヒラマサ・マダイ | イサキ・カンパチ | ブリ・アジの大群 | 寒ブリ・ヒラマサ | いちばんの大場所。遠く、潮が速い |
| 沖の大島 | ヒラマサ・マダイ | イサキ・アカハタ | ブリ・アジ | 寒ブリ・クエ | 島回りの瀬と磯 |
| 北の端の瀬 | ヒラマサ | （少ない） | ブリ | 寒ブリ | いちばん遠い |
| 北東の深場 | ケンサキ | ケンサキ | アカアマダイ | ヤリイカ | イカの夜漁 |
| 南西の浅瀬 | カサゴ | アカハタ・キジハタ | カサゴ | （少ない） | 浅い岩礁の根魚 |
| 東の漁礁群 | マダイ・イサキ | イサキ・キジハタ | マダイ | カサゴ | 漁礁ごとに当たり外れ |
| 中央の漁礁群 | マダイ | マダイ | アラ・クエ | アラ・クエ | 深い漁礁の大物 |

### 1-6 試験（`tests/round4.test.js`）

1. 水深：
   - 七つ曽根のいちばん浅い頂が 40〜48m、その周り（u 0、v 3000）が 105〜135m。
   - 北の端の瀬の頂上が 40〜55m。
   - 北東の深場の中心が 160〜200m。
   - 沖の大島の中心は陸（isLand true）。
   - (1500, 2000) の水深は、段1の前と同じ値（47m 前後、差 0.5m 以内）。
2. 今の漁場の魚が変わらない：
   - d = 1〜20 の各日で、`dayPlan(77, d).schools` のうち `far` でない漁場の群れ（id と counts）を比べる。
   - 段1の前の値を、試験の中に固定の配列として残す。作り方：段1の前に一度動かして JSON を作り、試験に貼る。
   - 量が多すぎるときは、id と合計尾数の組だけでよい。
3. 傾向：
   - 1年（60日）のうち、七つ曽根の BLUE_GROUNDS に、冬にブリ、秋にブリかヒラマサが出る日がある。
   - `groundSeason` は約2割（10〜30%）の日に季節の値から外れる。
4. 地名：七つ曽根・沖の大島・北の端の瀬・北東の深場・南西の浅瀬・東の漁礁群・中央の漁礁群の中心で、`areaNameAt` がその名前を返す。

画面写真で確かめる：港の海図、拡大海図（全体・6km）、3D（沖の大島が見える）。

---

## 段2：棚の設定（Sonnet 5.5・medium）

### 2-1 core

**`src/core/voyage.js`**
- `v.tanaPref = {}` を作る（漁法 id → `{ mode, value }`）。
- `export function setTanaPref(v, methodId, { mode, value })` を足す。
  - mode は `'auto' | 'bottom' | 'top' | 'echo'`。
  - value は m。0.5〜(最大水深)に収める。
- 操業の開始時（startOperation）に、`createOperation({ ..., tanaPref: v.tanaPref[hookMethod] || { mode: 'auto' } })` で渡す。
- 操業中に変えたら、`v.op.tanaPref` も同じものに更新する。
- voyageSnapshot は v を丸ごと保存するので、そのまま残る。復元で欠けていたら `{}` にする。

**`src/core/sounder.js`**
- `export function readTanaNear(obs, method, maxDepth, center, half = 3, nCols = 12)` を足す。
  - readTana と同じ。ただし、深さが [center−half, center+half] の外の bin は見ない。
  - 反応がないときは `{ tana: Math.min(center, bottom − 0.5, maxDepth), source: 'set' }` を返す。

**`src/core/fishing.js`**
- `readMethodTana` を `methodTana(op, obs, method, maxDepth, bottom)` にする。

| mode | 返すもの |
| --- | --- |
| 'auto' | 今の readMethodTana の結果 |
| 'bottom' | `{ tana: Math.min(maxDepth, Math.max(1, bottom - value)), source: 'set' }` |
| 'top' | `{ tana: Math.min(value, bottom - 0.5, maxDepth), source: 'set' }` |
| 'echo' | `readTanaNear(obs, method, maxDepth, value)` |

- 'fish' の段の読み直し（retune）と、'drop' での棚の追い方は、次のとおり。
  - 'bottom'：流れて水深が変わったら、毎ステップ `line.tana = bottom − value` に合わせる（'adjust' の段を使う）。
  - 'top'：読み直さない。
  - 'echo'：readTanaNear で読み直す。
  - 'auto'：今のまま。
- 落とし込み：
  - `tanaPref` の mode・value は「サビキの層」に使う。
  - 落とす深さは `op.tanaPref.drop`（既定 `method.offBottom` = 4）で、底からの m。
- 根魚・延縄・曳縄・イカ・ジギングは対象外（今のまま）。tanaPref があっても無視する。

### 2-2 画面（`src/ui/main.js`・`src/ui/screens.js`・`styles.css`）

- 操業パネル：
  - 一本釣り・泳がせ・落とし込みの操業パネルの上に「棚」の行を出す。
  - ボタン：`自動` `底から` `上から` `反応`（今の mode は強調）、`−1m` `+1m`。
  - 値の表示：例「底から 3m」「上から 18m」「反応 28m」。
  - 落とし込みでは、さらに「落とす：底から 4m」の −/+ 行を出す。
- 操業していないときも、漁法がこの3つなら、同じ行を操業パネルの手順の上に出す（始める前に決められる）。
- 「反応」を押すと、選ぶ状態になる。
  - 次に魚探の絵を押すと、その深さで棚を決める（mode 'echo'、value＝押した深さ）。そのときは印を打たない。
  - 選ぶ状態はトーストで知らせる：「魚探の反応を押して棚を選んでください」。
- キー：`[` で −1m、`]` で +1m（今の mode のまま）。手引きの操作一覧にも足す。

### 2-3 試験（`tests/round4.test.js`）

1. アジの層を選ぶ：
   - 小型和船、手巻き。1か所に、ベイト（iwashi）を fixedDepth 10・sigmaZ 2 で、アジ（aji）を fixedOffBottom 3（水深33m なので約30m）で置く。CALM、activityOverride 1.5。
   - auto で20分：アジの数を記録する。
   - `setTanaPref(v, 'handline', { mode: 'echo', value: 30 })` で20分：アジがより多い。仕掛けの深さが 27〜33m の間に留まる（op.lines[0].tana を毎分確かめる）。
2. 泳がせで底を狙う：
   - ベイト（10m）と、カンパチの群れ（depthFrac 0.85）を置く。活きアジは5尾。
   - `{ mode: 'bottom', value: 3 }` で、line.tana が bottom−3 ± 0.6 に留まる。カンパチが掛かる（30分、activityOverride 2）。
3. auto のときは、今までの試験（stage2・oyogase・round3）がそのまま通る。

e2e（PC）に1項目足す：一本釣りで操業中に `]` を3回押す → 棚の表示が「上から」か「底から」で 3m 変わる。

---

## 段3：ベイトの形と落とし込みの反応（Sonnet 5.5・high）

### 3-1 形（`src/core/world.js`）

- `export function baitShapeAt(school, t, world)` を足す。返すのは `'column' | 'band' | 'cloud' | 'scatter' | 'pressed'`。
  - ベイト（SPECIES[sp].bait）でなければ null を返す。
  - 純関数にする（潮・時刻・school.noiseSeed だけで決める）。

| 条件（上から順に判定） | 形 |
| --- | --- |
| 瀬のベイト（holdTo あり）、tidePhase の running > 0.5、速さ > 0.25 | pressed（底に押し付けられた帯） |
| 瀬のベイト、running > 0.3 または starting > 0.5 | column（底から立ち上がる柱） |
| 瀬のベイト、それ以外 | cloud |
| 沖のベイト、日の出前後と日の入り前後（twilight > 0.3） | band（表層の帯） |
| 沖のベイト、夜（daylight < 0.1） | scatter |
| 沖のベイト、昼 | cloud |

**schoolPose（pelagic）。** ベイトのとき、`p.shape` と、形ごとの深さの範囲を足す。

| 形 | 範囲 |
| --- | --- |
| column | zTop＝底から 0.55×水深 上（最低 6m）、zBot＝底−1 |
| pressed | 中心＝底−2、厚さ 3m |
| band | 中心＝今の pelagicDepthAt、厚さは sigmaZ×0.6、横の広がりは sigmaH×1.8 |
| cloud | 今のまま |
| scatter | sigmaH×2、sigmaZ×2、密度×0.5 |

**schoolDensity。** `p.shape === 'column'` のとき：
- 横：`sigmaH*0.5` の gauss。
- 縦：`[zTop, zBot]` で一様。端は 1.5m の gauss で細らせる。
- 密度：`n / (2π (0.5σH)² × (zBot − zTop))`。
- 他の形は、上の範囲と広がりの数値で、今の式（gauss）を使う。

### 3-2 落とし込みと捕食魚（`src/core/data.js`・`fishing.js`・`world.js`）

`data.js` に足す：

```js
export const BAIT_SHAPES = {
  column: { sabiki: 1.6, predator: 1.4, label: '底から立ち上がる柱' },
  pressed: { sabiki: 1.2, predator: 1.2, label: '底に押し付けられた帯' },
  cloud: { sabiki: 1.0, predator: 1.0, label: '中層の塊' },
  band: { sabiki: 0.8, predator: 0.6, label: '表層の帯' },
  scatter: { sabiki: 0.4, predator: 0.5, label: '散ったベイト' },
};
```

- 落とし込みの 'sabiki' の段：掛かる速さに `BAIT_SHAPES[shape].sabiki` を掛ける（d.best のベイトの形）。
- 捕食魚（follows のある青物）：
  - activityAt に `BAIT_SHAPES[追う群れの形].predator` を掛ける。
  - 追うベイトの形が column か pressed のとき、深さは「底−5m」（ベイトの足元）にする。

### 3-3 試験

1. 同じ量のベイト（3000尾）と同じブリの群れで、2時間の落とし込みの漁獲を比べる。
   - 一方は瀬のベイトで潮が効いている（column）。もう一方は沖のベイトで朝（band）。
   - ベイトの形は試験の中で `baitShapeAt` を固定して作る（world を作るときに、school.shapeOverride で決められるようにする）。
   - column の方が多い（band の 1.5 倍以上）。
2. column の日の魚探：
   - 群れの中心で pingColumn を取り、底から上に 10m 以上、反応（bins > 60）が切れずに続く。
   - band の日は、反応の厚さが 4m 以下。
3. 手引きの魚探の章に「落とし込みで釣れる反応／釣れにくい反応」の例を出す（段4の例 1〜4）。

---

## 段4：魚探反応を20種以上に（Sonnet 5.5・medium）

### 4-1 新しい描き方（`src/core/sounder.js` の pingColumn）

| 名前 | 作り | 値（data.js の `ECHO_EXTRA` に置く） |
| --- | --- | --- |
| プランクトンの層（DSL） | 薄い帯を足す。中心の深さ＝昼 0.7×水深（最大70m）、夜 18m、まずめは補間。厚さ 6m。水深 40m 以上の所だけ。 | strength 0.18、ゆらぎ noise1 |
| 水温躍層 | 夏と秋（calendarOf の季節）だけ。深さ 22m（夏）・30m（秋）に、厚さ 0.5m のごく薄い線。 | strength 0.10 |
| 二重反射 | 水深 < 30m のとき、底×2 の深さに、底の反射の 25% の線を描く（底より下）。 | 0.25 |
| 泡 | やや時化（`world.cond.weather.rough`、`weatherOf` の値）のとき、表層の雑音を 2.5m から 7m まで広げる。 | 0.45 |
| 二枚潮 | tideAmp ≥ 0.25 かつ running > 0.6 の日、瀬に付くアジ・イサキの群れの縦の中心を 2つに割る（±0.35×sigmaZ×3、半分ずつ）。schoolDensity で2つの gauss の和にする。 | split 0.35 |

### 4-2 例（`src/ui/echoExamples.js`）

今の9つに足して、合計20以上にする。

- それぞれ `{ id, title, note, cond, time, schools }` の形で、海の状態から描く（作り物の絵にしない）。
- note には「釣り人の読み」を1〜2文で書く。

| # | id | 題 | 作り方（schools・条件） |
| --- | --- | --- | --- |
| 1 | bait_column | 底から立ち上がるベイト（落とし込みで釣れる） | 瀬のベイト、column、潮が効いている。ブリ3〜6本が底−5m |
| 2 | bait_pressed | 底に押し付けられたベイト | pressed、潮が速い |
| 3 | bait_band | 表層の帯（落とし込みでは釣れにくい） | 沖のベイト、朝、band |
| 4 | bait_scatter | 夜に散ったベイト | 沖のベイト、夜、scatter |
| 5 | bait_hole | ベイトに突っ込む青物（穴が開く） | 今の bait_blue を、chased の穴が見える距離で |
| 6 | dsl_day | 昼のプランクトンの層 | 水深80m、魚なし、昼 |
| 7 | dsl_night | 夜に浮くプランクトンの層 | 同じ場所、夜 |
| 8 | thermo | 夏の水温躍層 | 夏の日、水深50m、アジの群れを躍層の下に |
| 9 | double | 浅場の二重反射 | 水深15m、魚なし |
| 10 | bubbles | 時化の泡 | rough の日 |
| 11 | aji_split | 二枚潮で割れたアジ | tideAmp 0.3、running |
| 12 | isaki_top | 瀬の頂上に立つイサキ | 今の isaki を、頂上（h の高い所）で |
| 13 | squid_lamp | 灯に寄ったイカの帯 | 夜、灯の下（集魚中の群れ） |
| 14 | kue_rock | 根に張り付く大物（クエ） | クエ1尾、根の頂上 |
| 15 | madai_scatter | 底べったりのマダイの点々 | 今の madai を広げて |
| 16 | sawara_fast | 表層を走るサワラ | サワラの群れ、船が走りながら |

- 今の9つ（aji_run・aji_slack・isaki・masaba・madai・bait・bait_blue・squid・reef）と合わせて、25例になる。
- 手引きの魚探の章（manual.js）は、例を全部、図つきで出す。
- 落とし込みの章からは、例の 1〜4 を参照する。
- `tools/echogallery.html` も新しい例を並べる。

### 4-3 試験

- `tests/manual.test.js`：魚探の章の例が 20 以上ある。
- `tests/round4.test.js`：
  - DSL：水深80m の昼は 50〜70m に、夜は 12〜24m に、反応の帯（bins 20〜90）がある。
  - 二重反射：水深15m のとき、28〜32m に線がある。
  - 二枚潮：割れた日のアジの反応は、縦に2つの山がある（4m 以上離れる）。

---

## 段5：仕上げ（Sonnet 5.5・medium）

1. 収支の測り直し：`node tools/econone.mjs <漁法> 6,26,41,56 1` を7漁法で。
   - 落とし込みとイカは、中型漁船（`cruiser_2 1`）でも測る。
   - 結果を VALIDATION の表にする。
   - 「ふつう」の目安（まともな日の黒字が数千〜1万G台）から大きく外れたら、止めて未決事項に書く（値段を勝手に変えない）。
2. 記録：
   - DECISIONS に C204〜 を足す。各段で決めたことを1行ずつ。理由は「PLAN_R4 段n」。
   - STATUS の「現在の段階」と「次の一手」。
   - VALIDATION に試験の件数と、画面で確かめたこと。
3. 公開：
   - `npm run build:page`
   - `cp dist/ryoshi-game.html` を、scratchpad の publish/ryoshi-game.html へコピーする。
   - Artifact で `https://claude.ai/artifact/Lc8UNWGpvdxYXdQuThEnwJ` に公開する（icon なし）。
4. コミット・プッシュ。返事で、次の作業とそのモデル・思考量を示す（次は人の試遊。直す所が出たら Opus で計画）。

---

## 段1で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次の4点。
  - 沖の大島の南の根・漁礁の位置を、島の中心から2300mに移した（1700mだと島の浅瀬に埋もれて試験が通らなかった）。`ooshimaS` の座標も (−5000, 27700)。
  - 東・中央の漁礁12＋8基は、中心が「ブロックの上」に来るよう x を5mずつずらした（`gyosho` は3マスに1マスが低い）。
  - 速さ：場所が増えて試験が約2.7倍遅くなったので、構造物を500mの格子で引く・遠い海の項を近海で飛ばす・動かない群れの水深を覚える、の3つで元の速さに戻した。
  - `tests/fixtures/round4-baseline.json` に、段1の前の群れ（16日分）を保存し、変わっていないことを試験で確かめる。

## 段2で実際にやったこと（Sonnet・記録）

- 計画とほぼ同じ。違いは次のとおり。
  - 棚の指定は `op` ではなく `v.tanaPref`（航海）に置き、`stepOperation` の `ctx.tanaPref` で渡す（海上の保存で JSON に直すと `op` との参照が切れるため）。
  - `readTanaNear` は、反応がないとき「選んだ深さ＋針の中心」を返す（`readTana` と同じ形に揃えた）。
  - 操業前の準備パネルと、泳がせの手順パネルにも棚の行を出す。

## 段3で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次のとおり。
  - 青物の「足元で待つ」は柱・押し付けのとき底−5mだが、押し付けのときはベイトの帯（底−2m）より少し上になる（ベイトの下には入れない）。既存の試験（青物はベイトの下）は、柱は柱の上端より下、押し付けは底の近く、それ以外はベイトの下、に直した。
  - 反応の形は、姿勢（`schoolPose`）に `shape`・`zTop`・`zBot`・`hs`（横の広がり倍率）・`sz`・`dm` を足して `schoolDensity` が読む。魚探は反応を同じ式で描くので、柱・帯・散が自動で絵になる。
  - 手引きは、まず落とし込みの章に文を足した（図は段4で）。

## 段4で実際にやったこと（Sonnet・記録）

- 計画どおり25種。違いは次のとおり。
  - 二枚潮の割れ幅は±σz×2にした（計画の±約1σでは重なって1つに見えた）。
  - 例ごとに `day`（季節）と `cond`（天気・潮）を指定できるようにし、標準は春3日目（躍層が出ない日）にした。
  - ベイトの柱・押し付けの例には捕食魚を描かない（追われて崩れるため）。
  - 水の映り（プランクトン・躍層・二重の底・泡）は `pingColumn` の bins にだけ足し、`maxFish`・`fishDepth`（自動の印や釣果の統計）には入れない。

## 段5で実際にやったこと（Sonnet・記録）

- 収支を8漁法で測り、第4期の前（計画を書いた時点のコード）と比べた（VALIDATION）。値段は変えていない。
- 根魚釣りのボットは遠い根を回らないようにした（回ると燃料が倍になり比較にならない）。
- 落とし込みの中型漁船の第4期の前の値は、測りが時間切れで取れなかった。

## 未決事項

- 決めた既定（ユーザーの返事がなかったため。変えるなら Opus で計画を直す）：
  - マップは 24km×36km。
  - 大型船は足さない。
- （Sonnet が止まったときは、この下に書く）
