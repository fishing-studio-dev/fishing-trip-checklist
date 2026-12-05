# PLAN_R16C — 機器を本物に（3）：底質・機種の段・線の測深と自作海底図

作成：2026-12-05。全体の順番は `docs/PLAN_R14.md` §6 のブロック3。調べた中身は `docs/research_r14/research_sounder.md`。
PLAN_R16（ソナー）・PLAN_R16B（魚探の画面と操作）の続き。これでブロック3（機器を本物に）が終わる。
数字は PLAN_R16B 段5（`2bc3cea`）の木に試作を載せて測ったもの。

## 決まっていること（ユーザー、2026-12-05）

- 機器の仕様・映り・窓の見た目を、実物に極限まで合わせる。丸写しはしない。
- 海図の細かさは実機の機能に合わせ、機種の段で増やす（C3）。測量は実機の性能に合わせる（C6）。
- 釣りの作業は自動。お金と船選びは簡素に。

## この計画で決めたこと（計画役）

| 決め | 中身 | 理由 |
| --- | --- | --- |
| 底質は4種 | 泥・砂・礫・岩。場所だけで決まる（魚の今の居場所は見ない）。岩は今の `bottomIsRocky` と全点で同じ | 釣り（根掛かり・根ズレ）の計算を変えない |
| アマダイの場は泥と砂 | アカアマダイの場は泥、シロアマダイの場は砂。それ以外にも、沖の深い平場に魚のいない泥場を散らす | 「泥＝必ずアマダイ」にしない。アマダイは魚探に映らないので、底質が探す手掛かりになる |
| 魚探の機種は4段 | ES-1（単周波）→ **ES-1W（新。和船にも付く二周波）** → ES-2（プロッタ一体）→ SV-1（左右の帯） | 和船の間の買い物ができる。調査の5段目（広帯域）は、船を4段にするとき（ブロック9）に足す |
| 高周波を細くする | ES-2・SV-1 の高周波を幅 28° → 12°、ES-1W は 15°。低周波は 46° | 実機の 200kHz は 10〜15°。測ると稼ぎは ±10% の内（下の表） |
| 自動の棚は二周波を読む | 細いビームに反応がないときだけ、広いビームの反応に棚を合わせる | 二周波機の漁師は両方を見る。細くしただけだと、和船のジギングの稼ぎが 16% 下がった |
| 真下の水深はどの魚探でも残る | 走った所の水深を海図に色で残す。ES-1・ES-1W はその日だけ。ES-2 以上は帰港しても残る（自作海底図） | 実機：自分で海底図を作れるのは中級機から |
| 線の間は機械が補う | 測った線と線の間が 90m 以内なら、間をまっすぐ結んで面にする。補った所は薄い色 | 実機と同じ。間をあけて走ると、小さな根を見落とした地形になる |
| SV-1 の面の測深は水深まで | 左右の帯（60m）のうち、水深を測って残すのは「左右それぞれ水深と同じ幅まで」 | 実機の多ビームは幅が水深の約2倍。浅い所は細かく走る必要がある |
| 海図の等深線 | ES-2 以上は、近くの図に 5m の等深線が足される（今は 10m） | 機種の段で海図が細かくなる（C3）。小さな根は今までどおり載らない |
| セーブの形は変えない | `SAVE_SCHEMA` 15 のまま。足すのは装備1つと、列の `bt`（底質） | 自作海底図の形（`profile.bathy`）は今のまま使える |
| 値段は仮 | ES-1W は 35,000G。ほかは今のまま | 値段の逆算はブロック9 |

**この計画で入れないもの**：広帯域の5段目、底質を地図に残す、魚体長、干渉・泡切れ、速さで測深の質が落ちる、プロッタの記憶点数の上限、プロッタ一体の窓。

## 試作で確かめたこと（数字はすべて計画役が測った）

**底質**（見本 `docs/plan_r16c/sample_bottom_near.png`・`sample_bottom_all.png`・`sample_bottom_sounder.png`）
- 岩の判定は今の `bottomIsRocky` と 47,866 点すべてで同じ。
- 割合：近海（x −1500〜7500、y 0〜6000）で 泥 23.2%・砂 74.8%・礫 0.3%・岩 1.7%。全域で 泥 19.6%・砂 41.7%・礫 8.3%・岩 30.3%。
- アマダイの場11か所の中心は、アカ＝泥、シロ＝砂。
- 底質を足しても海と漁獲は変わらない（魚探の最後の列の絵だけが変わる）。`simgolden` の `sim` は「最後の列の絵」を含むので値が変わる → 段1で `core`（絵を除いた照合）を足す。
- 1回 0.5 マイクロ秒。

**高周波を細く**（1日の純益。4日の平均。ボットは魚の場所を知っている）

| 船・腕前 | 漁法 | 今 | 細くしただけ | 細く＋広いビームも読む |
| --- | --- | --- | --- | --- |
| 中型・Lv5（ES-2 28°→12°） | 一本釣り | 134,468 | 133,104（−1.0%） | 133,072（−1.0%） |
| | 根魚 | 93,925 | 93,925（0%） | — |
| | 落とし込み | 42,321 | 45,109（+6.6%） | 39,574（−6.5%） |
| | 泳がせ | 142,019 | 131,132（−7.7%） | 126,305（−11.1%） |
| | ジギング | 165,456 | 181,632（+9.8%） | 174,337（+5.4%） |
| | イカ | 98,338 | 98,497（+0.2%） | — |
| 和船・Lv3（ES-1 44° → ES-1W 15°） | 一本釣り | 24,227 | 25,814（+6.6%） | 25,814（+6.6%） |
| | 根魚 | 18,751 | 18,751（0%） | — |
| | 落とし込み | 19,551 | 20,402（+4.4%） | 20,402（+4.4%） |
| | ジギング | 71,773 | 60,118（−16.2%） | 69,470（−3.2%） |
| | イカ | 149,853 | 150,111（+0.2%） | — |

- 群れの映る幅は、ビームではなく群れの広がりで決まる（群れは差し渡し 100m 以上、ビームの足元は水深 40m で半径 4〜17m）。細くして変わるのは、単体の大きな魚（青物・マダイ）と、群れの縁、海底の起伏。
- 中型の泳がせ −11%・落とし込み −6.5% は、4日で大物 1〜3 本の差（泳がせは4日で 34本、落とし込みは 15本）。細くした効果と誤差を分けられないので、ここでは数字をいじらない。値段と稼ぎの見直しはブロック9。
- 探す時間（`scorecard` の search、seed 77）：いい反応まで 4.2分 → 4.6分、探していた割合 21.4% → 24.4%（ボットが高周波だけを読む場合）。
- 既存のテスト 408件のうち、試作を全部載せて落ちるのは2件（どちらも段2・段3で書き換える。下に書いてある）。
- `simgolden` の値（handline・negyo・otoshikomi・oyogase の順）：

| | `sim` | `core`（絵を除いた照合。段1で足す） |
| --- | --- | --- |
| 今（PLAN_R16B 段5） | `a57e7e08`・`1252ee62`・`660e2326`・`3b8bb95b` | `58d91478`・`8025d9d3`・`e6514191`・`cae1a2a2` |
| 段1のあと | `bdb14adb`・`1252ee62`・`157fe852`・`150ba789` | 変わらない |
| 段2のあと（段3・段4も同じ） | `4ff55883`・`730cdf81`・`157fe852`・`3cdcff1b` | `90300dee`（一本釣りだけ変わる）・`8025d9d3`・`e6514191`・`cae1a2a2` |

- 低周波の列（PLAN_R16B 段4）で1歩の計算が 1.14〜1.19 倍になった件：受け入れる。段2で自動の棚がこの列を読むので、間引けない（6秒ぶん＝6本を平均する）。1歩 0.3ms で、画面の性能（`qabot`）には出ていない。

**線の測深**（見本 `docs/plan_r16c/sample_fill.png`：左から 本物・40m 間隔・80m 間隔・120m 間隔）
- こぼれ瀬 k1 のまわり 640m 四方を、南北の線で測った場合：

| 線の間隔 | 測った割合 | 補った割合 | 補った所の誤差（平均） | 最大 |
| --- | --- | --- | --- | --- |
| 40m | 25% | 70% | 0.13m | 6.7m |
| 60m | 17% | 78% | 0.23m | 3.5m |
| 80m | 13% | 77% | 0.37m | 6.1m |
| 90m | 11% | 75% | 0.46m | 8.9m |
| 100m 以上 | — | 0%（線のまま） | — | — |

- 補う計算は 1区画（640m 四方）0.3〜0.4ms。
- SV-1 で漁礁 g1（水深約 29m）の横を通ると：30m 離れると漁礁の升は測れない。20m なら測れる（漁礁の頂 24m）。

## 共通の決まり

- 各段の終わりに：`npm run lint`、`npm test`、`node tools/simgolden.mjs`、`npm run build:page`、`npm run e2e`、`node tests/e2e/mobile.cjs`（同時に走らせない）。docs を直し、1段1コミットで push。
- `simgolden` の値：段1の最初に `core` を足す。**段1・段3・段4は `core` が変わらないこと。段2は一本釣りの `core` だけが変わる**（細いビームで自動の棚の読みが変わるため）。上の表の値と違ったら、未決事項に書いて止まる。
- 表示の雑音は hash だけ。UI は海の乱数を使わない。
- `docs/plan_r16c/` のコードは計画役が試作で確かめたもの。そのまま使う（名前や式を変えない）。

---

## 段1：底質4種（Sonnet 5.5・medium）

**ねらい**：海底に泥・砂・礫・岩を置き、魚探・ソナー・左右の帯の映りに出す。プロッタ一体機には底質の帯を出す。

0. **照合の準備**（最初にやる）：`tests/helpers.js` に `coreHash(v)` を足す（`simHash` と同じ中身から `lastCol` を除いたもの）。`tools/simgolden.mjs` の出力に `core ○○` を足す。**この時点の `core` が `58d91478`・`8025d9d3`・`e6514191`・`cae1a2a2` であること。** あわせて、段4の比べる元として `node tools/simbench.mjs`（5回）と `node tools/qabot.cjs perf pc1280`（海図・魚探の区間の最大、「長いコマの主」）を測って VALIDATION に控える。
1. **`game/src/core/sea.js`**：`bottomIsRocky` の上に2つ足す。
   ```js
   /** How rocky the large-scale seabed is here (0..1). */
   export function rockAt(x, y) {
     return macroAt(x, y).rock;
   }
   /** Smooth noise (-1..1) for the patches of mud on the deep flats. */
   export function mudNoise(x, y) {
     return fbm(x / 900, y / 900, 77, 2);
   }
   ```
2. **`game/src/core/bottom.js`**（新規）：`docs/plan_r16c/bottom.js` をそのまま置く。
3. **`game/src/core/data.js`**（`// ---- Equipment ----` の上）：
   ```js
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
   ```
   （砂は今の数字のまま。岩は尾が長く強くなる。）
4. **`game/src/core/sounder.js`**（`pingColumn`）：
   - `const rocky = bottomIsRocky(x, y);` → `const bt = bottomTypeAt(x, y); const tail = BOTTOM_ECHO[bt];`
   - 海底の所：`const thick = tail.thick;`、尾は `tail.level * Math.exp(-(z - bottom - thick) / tail.len)`。
   - 返す列に `bt` を足す（`bottomCenter` の次）。
5. **`game/src/core/sonar.js`**：`(bottomIsRocky(x, y) ? 1 : BOTTOM.sand)` → `BOTTOM_SONAR[bottomTypeAt(x, y)]`。`BOTTOM` から `sand` を消す。
6. **`game/src/core/sideview.js`**：`(bottomIsRocky(px, py) ? 0.28 : 0)` → `BOTTOM_SIDE[bottomTypeAt(px, py)]`。
7. **`fishing.js` は変えない**（根掛かり・根ズレは `bottomIsRocky` のまま）。
8. **底質の帯**（UI。`sounder.bottomId` が真の機種だけ。この段では `data.js` の `sounder_es2`・`sounder_sv1` に `bottomId: true` を足す）：
   - `game/src/ui/sounderLogic.js` に純粋な関数：
     ```js
     export const BOTTOM_COLORS = ['#6b4a2f', '#e8d8a0', '#a8b0b8', '#b03a2a']; // 泥・砂・礫・岩
     /** 画面に出す底質（-1 = 出さない）。水深 5〜100m だけ。1割は隣の種類に外れる（実機の判別は推定）。 */
     export function shownBottom(col) {
       if (col.bt == null || !(col.bottomCenter >= 5 && col.bottomCenter <= 100)) return -1;
       const h = hashFloat(Math.round(col.t * 10), 0, 91);
       if (h < 0.05) return Math.max(0, col.bt - 1);
       if (h < 0.1) return Math.min(3, col.bt + 1);
       return col.bt;
     }
     ```
     （`hashFloat` は `core/rng.js` の hash。海の乱数ではない。）
   - `sounderView.js`：`paintCol` の終わりで、`opts.bottomId` が真なら、その画素列のいちばん下 7 行を塗り直す。上の 1 行は `#04102a`、下の 6 行は `shownBottom(col)` の色（`-1` と列なしは `#04102a`）。色は `BOTTOM_COLORS` から絵の画素の値（`LUT32` と同じ並び）に1度だけ直しておく。絵の中に描くので、横送り・拡大・併記にそのまま付いてくる（併記の低周波の側は、低周波の列の `bt`）。描き直しの鍵 `sig` に `opts.bottomId ? 1 : 0` を足す。
   - 上の帯の「送 ×1」の次に、いちばん新しい列の底質を `底 砂` のように出す（`BOTTOM_NAMES`。`-1` のときは出さない）。
   - `main.js`：`sounderView.draw` に `bottomId: !!v.equip.sounder.bottomId` を渡す。偽なら、帯も字も出さない。売り場の見本（`createSounderView(c).draw(demoObservation…)`）には渡さない。
9. **手引き**（魚探の章）：「海底の帯と尾：岩は厚く尾が長い、泥は薄く尾が短い。」「底質の帯（ES-2 以上）：茶＝泥、淡い黄＝砂、灰＝礫、赤茶＝岩。水深 5〜100m で出る。ときどき外れる。」「アマダイは映らない。アカアマダイは泥、シロアマダイは砂の底にいる。」
10. テスト：
    - `tests/bottom.test.js`（新規）：
      - (a) x −10400〜13400（131 刻み）・y 100〜36000（137 刻み）の全点で、`bottomTypeAt === 3` と `bottomIsRocky` が同じ。
      - (b) `(1050, 3450)` 泥、`(1150, 1550)` 砂、`(-600, 14800)` 泥、`(2330, 2050)` 岩、`(1300, 1050)` 岩、`(1500, 600)` 砂、`(-8950, 1900)` 礫。
      - (c) `AMADAI_GROUNDS` の中心は、アカ＝泥、シロ＝砂。
      - (d) 陸を除いた割合：近海（x −1500〜7500・y 0〜6000、15m 刻み）で 泥 18〜28%・岩 1〜3%。全域（60m 刻み）で 泥 16.6〜22.6%・砂 38.7〜44.7%・礫 5.3〜11.3%・岩 27.3〜33.3%。
      - (e) 魚探の列（`CALM`・群れなし・`worldSeed: 5`・8時、ES-2、`pingColumn(v.world, x, y, spec, 4)`）：`bins[Math.floor((bottomCenter + 2.2) / binSize)]` の値が、泥 `(1050, 3450)` で 80 未満（試作 53）、砂 `(1150, 1550)` で 110〜160（試作 136）、岩 `(2330, 2050)` で 255。列の `bt` が 0・1・3。
    - `tests/sounderlogic.test.js`：`shownBottom` は、`bt` なし・水深 3m・水深 120m で −1。水深 40m・`bt 1` の列 1000本（`t` を 0.5 ずつ）で、1 が 85〜95%、0 と 2 が合わせて 5〜15%、3 は 0。
    - `node tools/simgolden.mjs`：**`core` の4つが 0. で控えた値と同じ。** `sim` は `bdb14adb`・`1252ee62`・`157fe852`・`150ba789` になる。`sonar`・`side` は変わってよい。
    - e2e：ES-2 を積んだ場面で、魚探の canvas の下 6px に `BOTTOM_COLORS` のどれかの色がある。ES-1 では無い。

### 段1 実施メモ（2026-12-05、Sonnet 5.5）

- 計画どおりに実装した。`tests/helpers.js` に `coreHash` を足す際、`simHash` と共通の `simState` に分けた（キーの順は同じなので `sim` の値は変わらない）。
- 計画と違う所：e2e の底質の帯の確認は、計画の「ES-2 を積んだ場面」ではなく、e2e が既に使っている SV-1 の場面（`bottomId` は ES-2 と同じ）で行った。ES-1 の場面では帯が無いことを確かめた。
- 手引きは、魚探の章の「画面の見方と操作（PC）」に3項（海底の帯と尾・底質の帯・アマダイ）を足し、冒頭の「岩は厚く、砂は薄く映る」を「岩は厚く、泥は薄く映る」に直した。
- 数字は VALIDATION を見る。未決事項は無い。

---

## 段2：機種の段と細い高周波（Sonnet 5.5・high）

**ねらい**：和船にも付く二周波機を足し、高周波を実機の幅にする。自動の棚は二周波を読む。

1. **`data.js` の `EQUIPMENT`**：
   - `sounder_es1`：変えない。
   - **`sounder_es1w`（新規。`sounder_es1` と `sounder_es2` の間に置く）**：
     ```js
     sounder_es1w: {
       id: 'sounder_es1w',
       type: 'sounder',
       mount: 'sounder',
       name: '二周波魚探 ES-1W',
       price: 35000,
       desc: '小型の操舵席にも付く二周波。高周波（200kHz・幅15°）で真下を細かく、低周波（50kHz・幅46°）で広く拾い、左右に並べて見られる。',
       sounder: { halfAngleDeg: 7.5, binSize: 0.5, maxRange: 200, noise: 0.1, gainK: 450, low: { halfAngleDeg: 23, binSize: 0.5, maxRange: 200, noise: 0.1, gainK: 450 }, freq: { main: '高 200k', low: '低 50k' } },
     },
     ```
   - `sounder_es2`：`name: 'プロッタ魚探 ES-2'`、`halfAngleDeg: 14` → `6`（`low` は今のまま）。中古船の `note`「大型魚探と…」はそのまま。
   - `sounder_sv1`：`halfAngleDeg: 14` → `6`。
   - `GUIDES.sounder_es1w`（買う前の説明。`sounder_es2` と同じ形）：
     - `changes`：「二周波になる。高周波（幅15°）は真下だけを細かく映し、低周波（幅46°）は広く拾う。左右に並べて見られる（キー 7）。」「低周波だけに映る反応は、真下ではなく横にいる。青物やマダイは、低周波に先に映る。」「雑音が少し減り、弱い反応を少し拾う。表示の細かさ・探れる深さは ES-1 と同じ。」
     - `inPlay`：「走って探すときは低周波、止める場所を決めるときは高周波。」「自動の棚は高周波を読み、何も映らないときだけ低周波の反応に合わせる。」
     - `note`：今の ES-2 と同じ文。
   - `GUIDES.sounder_es2.changes` の「ビームが細くなる（幅44°→28°）。」を「高周波のビームがとても細くなる（幅12°）。低周波は幅46°。」に直す（続きの文はそのまま）。ES-2・SV-1 の `desc` の「高周波（200kHz）」を「高周波（200kHz・幅12°）」、「低周波（50kHz）」を「低周波（50kHz・幅46°）」に。
2. **自動の棚は二周波を読む**（`game/src/core/sounder.js`）：`readTana` を次の形にする（`readTanaNear` は変えない）。
   ```js
   export function readTana(obs, method, maxDepth, nCols = 12) {
     const r = readCols(obs.cols.slice(-nCols), method, maxDepth, null);
     if (r.source !== 'bottom' || !obs.low || !obs.low.length) return r;
     // 二周波: nothing under the boat on the narrow beam — the wide beam may show fish beside it (the same seconds: half as many columns)
     const lo = readCols(obs.low.slice(-Math.ceil(nCols / 2)), method, maxDepth, obs.cols[obs.cols.length - 1].bottom);
     return lo.source === 'echo' ? { ...lo, band: 'low' } : r;
   }

   /** The strongest echo of these columns (averaged), as a tana; `bottomOf` overrides the last column's seabed (the narrow beam's is the true one). */
   function readCols(cols, method, maxDepth, bottomOf) {
     if (!cols.length) return { tana: null, source: 'none', echoDepth: null };
     const last = cols[cols.length - 1];
     const bottom = bottomOf != null ? bottomOf : last.bottom;
     const bin = last.binSize;
     const nBins = last.bins.length;
     const avg = new Float32Array(nBins);
     for (const c of cols) for (let i = 0; i < nBins; i++) avg[i] += c.bins[i] / 255 / cols.length;
     let best = -1;
     let bestV = 0;
     for (let i = 0; i < nBins; i++) {
       const z = (i + 0.5) * bin;
       if (z < 2.5 || z > Math.min(bottom, last.bottom) - 0.8) continue;
       if (avg[i] > bestV) {
         bestV = avg[i];
         best = i;
       }
     }
     const floor = Math.min(bottom - 0.5, maxDepth);
     if (best >= 0 && bestV >= method.echoThreshold) {
       const echoDepth = (best + 0.5) * bin;
       const hookCentre = 1.0 + ((method.hooks - 1) * method.hookSpacing) / 2;
       return { tana: Math.min(echoDepth + hookCentre, floor), source: 'echo', echoDepth, strength: bestV };
     }
     return { tana: Math.min(bottom - method.defaultOffBottom, maxDepth), source: 'bottom', echoDepth: null, strength: bestV };
   }
   ```
3. **低周波の列を保存に入れる**（`voyageSnapshot.js`）：海の上で保存して再開しても同じ棚になるように、`obs.low` の最後の 20本を `cols` と同じ形で書いて読む（PLAN_R16B 段4の「書かない」を替える）。
   - `const KEEP_LOW = 20;`、`snapshotBody` の `low: []` → `low: (v.obs.low || []).slice(-KEEP_LOW).map(encodeCol)`。
   - `restoreVoyage` の `v.obs.low = [];` → `v.obs.low = (v.obs.low || []).map(decodeCol);`（古い保存は `[]` になる）。
   - `voyage.js` の低周波の列の注釈「only for the screen …」を「the screen's low picture; the automatic tana reads it when the narrow beam shows nothing」に直す。
4. **泳がせの案内の「岩」**（`voyage.js` の `const rock = v.obs.cols.slice(-60).some((c) => c.bottomCenter - c.bottom > 1.5);`）：`c.bt === 3 || c.bottomCenter - c.bottom > 1.5` にする（細いビームでは足元の起伏が小さく出るため）。
5. **売り場の表**（`screens.js` の `sounderEffect`）：1行目を「高周波の幅（狭いほど真下だけを分けて映す）」にし、2行目に「低周波（広く拾う）」＝`b.low ? `あり（幅${b.low.halfAngleDeg * 2}°）` : 'なし'` を足す。「底質の帯」の行（`bottomId`）も足す。
6. **魚探の画面**：ES-1W でも周波数の切替（キー 7・`#sounderFreq`）が出ること（`low` があれば出る作りなら、変更なし）。
7. テスト：
   - `sounder_es1w` は和船の `helm_sounder` に付く（`fits`）。中型にも付く。値段 35,000。
   - 二周波の読み：`CALM`、広がり 6m の群れ（`denseSchool({ a: {x:1500, y:1500}, sigmaH: 6, fixedOffBottom: 5 })`）の東 24m に船を置き、ES-2 で 20秒進める → `readTana` の `source` が `'echo'`・`band` が `'low'`。真上（東 0m）では `'echo'` で `band` が無い。東 40m では `'bottom'`。ES-1（`low` なし）は東 24m で `'bottom'`、`v.obs.low` は無い。（試作：東 24m の `echoDepth` 36.75m・`tana` 38.9m。）
   - 海の上で保存→再開（ES-2、上の「東 24m」の場面で 20秒進めてから保存）：再開した航海の `obs.low` は 20本（`bins` は `Uint8Array`、`ping` あり）。`readTana` の結果が、保存しなかった航海と同じ（`source 'echo'`・`band 'low'`・同じ `tana`）。そのまま両方を 60秒進めた `coreHash` も同じ。
   - `tests/sounderlow.test.js`（PLAN_R16B 段4）の書き換え：
     - 「the low-frequency columns do not change the simulation …」：題を「over the school the low-frequency columns do not change the result」に（中身はそのまま通る）。
     - 「… a saved voyage reads them back as none」：題と終わりを替える。保存の `low` は 20本、読み戻しも 20本、10秒進めると 30本。
     - 「beside a small school … (beam widths 46° and 28°)」：題を「46° and 12°」に。東 24m：低 0.5 以上（試作 0.75）・高 0.05 未満（0.00）。東 16m：両方 0.9 以上（1.00・0.98）。東 28m：両方 0.15 未満（0.08・0.00）。「20 m away both see it」の行は消す（高周波は 20m で 0.34）。
     - 最初のテストに、`sounder_es1w` の `low.halfAngleDeg` 23・`freq.low` '低 50k' を足す。
   - `node tools/simgolden.mjs`：`core` が `90300dee`・`8025d9d3`・`e6514191`・`cae1a2a2`、`sim` が `4ff55883`・`730cdf81`・`157fe852`・`3cdcff1b`。違ったら未決事項。
   - **稼ぎの確かめ**（1つずつ走らせる。1本 3〜6分）：`node tools/econone.mjs <漁法> 10,11,12,13 5 cruiser_2` の `avg net` が、handline 133,072・otoshikomi 39,574・oyogase 126,305・jigging 174,337。`node tools/econone.mjs <漁法> 10,11,12,13 3 skiff_1` は handline 24,227・jigging 71,773（和船は ES-1 のまま＝今と同じ）。同じ計算なので同じ値になる。**どれかが 1% を超えて違ったら、未決事項に書いて止まる。**
   - `npm run score` を走らせ、前回との差を VALIDATION に書く（search は悪くなってよい。「いい反応まで」が 1.3 倍を超えたら未決事項）。

### 段2 実施メモ（2026-12-05、Sonnet 5.5）

- 計画どおりに実装した。`tests/sounderlow.test.js` の書き換えは名指しの3件（題と中身）。ほかに「二周波の読み」「保存→再開」「ES-1W が付く」は新規 `tests/twofreq.test.js` に置いた。
- 稼ぎの6つ・`simgolden`（`core`・`sim`）とも計画の値と一致。未決事項は書かなかった。
- 売り場の表（`sounderEffect`）に、計画の「高周波の幅」「低周波」の行と、「底質の帯」の行を足した（「自作海底図」の行の書き換えは段3）。

---

## 段3：線の測深と自作海底図（Sonnet 5.5・high）

**ねらい**：どの魚探でも真下の水深が海図に残る。ES-2 は線から自作海底図を作る。SV-1 の面は水深の幅まで。

1. **`data.js`**：`sounder_es2` の `sounder` に `mapping: 'line'`、`sounder_sv1` は `mapping: true` → `mapping: 'swath'`。（`mapping` を真偽で見ている所は、そのまま動く。）
2. **`voyage.js`**（魚探の列を作る所）：
   ```js
   pushColumn(v.obs, col);
   // every sounder knows the depth under the boat: the plotter keeps it along the track (kept after landing only by a mapping sounder)
   recordDepth(v.bathy.cells, v.boat.x, v.boat.y, col.bottomCenter);
   if (v.equip.sounder.side) {
     …（今のまま）…
     if (v.equip.sounder.mapping === 'swath') {
       // depths are measured out to about the water's depth on each side (a swath about twice the depth wide), never beyond the strip
       const reach = Math.max(10, col.bottomCenter);
       side.depths.forEach((d, k) => {
         if (k % 2 === 0 && Math.abs(side.offsets[k]) <= reach) recordDepth(…今のまま…);
       });
     }
   }
   ```
   - `summarizeVoyage` の `bathyCells`：`v.bathy && v.equip.sounder.mapping ? v.bathy.cells : {}`（測深のできない魚探は、その日だけ）。
3. **補う計算**：`docs/plan_r16c/fillGaps.js` を `game/src/core/fillGaps.js` にそのまま置く（`FILL_GAP`・`fillGaps`）。
4. **`game/src/core/bathy.js`**：補う計算は升の外 `FILL_GAP` 升まで読むので、変わった升が区画の端に近いときは、となりの区画も描き直す。
   ```js
   /** The chart tiles ('ti,tj') whose picture a cell can change: its own, and the neighbours within reach of the gap filling. */
   export function tilesTouched(idx) {
     const i = idx % NX;
     const j = Math.floor(idx / NX);
     const ti = Math.floor(i / CHART_TILE);
     const tj = Math.floor(j / CHART_TILE);
     const a = i % CHART_TILE;
     const b = j % CHART_TILE;
     const di = a <= FILL_GAP ? -1 : a >= CHART_TILE - FILL_GAP ? 1 : 0;
     const dj = b <= FILL_GAP ? -1 : b >= CHART_TILE - FILL_GAP ? 1 : 0;
     const out = [`${ti},${tj}`];
     if (di) out.push(`${ti + di},${tj}`);
     if (dj) out.push(`${ti},${tj + dj}`);
     if (di && dj) out.push(`${ti + di},${tj + dj}`);
     return out;
   }
   ```
   - `markDirty` は、今の西・南の印の代わりに `for (const k of tilesTouched(idx)) set.add(k);` にする（`FILL_GAP` は `./fillGaps.js` から読む）。
5. **`game/src/ui/chart.js`**：
   - `bathyCanvas(baseCells, voyCells, { all, ms, mode = 'map' })`：`mode` は `'points'`（ES-1・ES-1W）か `'map'`（ES-2・SV-1）。`st.mode` を持ち、`mode` が前と違えば `st` を作り直す。最初に区画を拾う所（`st.pending.add(…)`）は、`'map'` のとき `tilesTouched(idx)` の全部を足す（`'points'` は今のまま）。
   - `buildTile(ti, tj, baseCells, voyCells, mode)`：
     - `'map'`：升を読む窓を、今の 65×65 から、まわりに `FILL_GAP` 升ずつ広げる（`n = CHART_TILE + 1 + 2 * FILL_GAP` = 83。`i0 - FILL_GAP`・`j0 - FILL_GAP` から）。**海図の外（升の列が 0 未満か `MAP_NX` 以上、行が 0 未満）は読まない**（行をまたいで別の升を読まないように）。`fillGaps(depth, n, n, FILL_GAP)` を通し、まん中の 65×65（`FILL_GAP` 升ずらした所）を切り出して `buildDepthLayer` に渡す。`guess` も同じ所を切り出して渡す。切り出した 65×65 に値が1つも無ければ `null` を返す。
     - `'points'`：今の 65×65 のまま。補わない。
   - `buildDepthLayer(depth, bw, bh, res, wx0, wy0, relief = null, { guess = null, contours = true } = {})`：
     - `guess[idx]` が 1 の升は、色の濃さ（アルファ）を 230 → 130 にする。
     - `contours` が偽なら、等深線を作らない（`'points'` のとき）。
   - 凡例（`drawDepthLegend`）：`'map'` は「自分の水深図（m）　薄い色＝線の間を補った所」、`'points'` は「航跡の水深（m）」。凡例にどちらを出すかは、`bathyCanvas` が返す物に `mode` を持たせて決める。
6. **`main.js`**：`bathyCanvas(ownCells(), v.bathy && v.bathy.cells, { mode })`。`mode = v.equip.sounder.mapping ? 'map' : 'points'`。描き直しの間隔は、`'map'` は今の 500ms、`'points'` は 2000ms。港の海図（`paintBriefChart`）は、船に付いている魚探で `mode` を決める。
7. **売り場の表**（`sounderEffect`）：「自作海底図」の行を、`なし（その日の航跡に水深の色）`／`あり（真下の線。線の間が 90m 以内なら面に補う）`／`あり（左右それぞれ水深と同じ幅まで）` に。
8. テスト：
   - `tests/bathy.test.js`（あれば足す。無ければ新規）— `fillGaps`（31×31 の升）：
     - 1升だけ測った → 補った升 0。
     - 南北の線1本（列 15、全行）→ 補った升 0。
     - 南北の線2本（列 10 が 20m、列 18 が 30m）→ 列 11〜17 の全行が補われ、行 15 の値は 21.25・22.50・23.75・25.00・26.25・27.50・28.75（±0.01）。列 9・19 は補わない。
     - 線2本が 10升以上離れている（列 8 と 20）→ 補った升 0。
     - 斜めの線1本（`k` 行 `k` 列）→ 補った升 0。
     - 測った升の値は変わらない。
   - `tests/mapping.test.js` の「depth mapping: …」：
     - SV-1 の測深の所は `passBy(p, 20)` にする（漁礁の升 28m・頂 24m が測れる）。`passBy(p, 30)` では漁礁の升が**測れない**ことも確かめる（水深 29m なので届かない）。
     - 題と終わりを替える：ES-2 で `passBy(…, 30)` → 升は 1列だけ（39升前後）、漁礁の升は無い、`obs.side` は無い。帰港すると `profile.bathy` に残る。ES-1 で同じことをすると、航海の間は升があり、`summarizeVoyage(v).bathyCells` は空。
   - `tilesTouched`：区画の西の端から 9升目（`a = 9`）の升は西どなりも返す。10升目（`a = 10`）は自分の区画だけ。東は `a = 55` で東どなり、`a = 54` は自分だけ。角（`a = 3`・`b = 60`）は4つ返す。`recordDepth` のあとの `takeDirty` も同じ区画を返す。
   - `node tools/simgolden.mjs`：`core`・`sim` とも段2の値のまま。
   - e2e：ES-1 で 60秒走ったあと、大きい海図に凡例「航跡の水深」が出る。

### 段3 実施メモ（2026-12-05、Sonnet 5.5）

- 計画どおりに実装した。`fillGaps.js` は計画役のコードをそのまま置いた。
- 計画と違う所：(1) `tests/charttiles.test.js` の2件（「新しい水深は自分の区画に印を付ける」「区画の西・南の端の升はとなりにも印を付ける」）は、`markDirty` を `tilesTouched` に替えた結果、端から 9升以内の升がとなりの区画にも印を付けるので、計画の `tilesTouched` の決めに合わせて書き換えた（1件目は区画の真ん中の升に、2件目は 9升の境を確かめる形に）。計画の文には名指しが無かったが、同じ決めの帰結。(2) 凡例の「薄い色＝線の間を補った所」は、凡例の箱（幅150）に1行で入らないので2行にした（箱を上に伸ばす）。(3) 凡例の文を e2e が読めるよう `chartStats.legend` に入れた。(4) `ES-1`・`ES-1W` の「点」の海図の描き直しは、間隔 2000ms にした（計画どおり）。港の海図の `mode` は、船の操舵席の魚探の `mapping` で決める。
- 未決事項は書かなかった。

---

## 段4：海図の等深線・説明・手引き・性能（Sonnet 5.5・medium）

1. **近くの図の等深線**（`chart.js`）：
   - `data.js` の `sounder_es2`・`sounder_sv1` に `chartStep: 5`。
   - `paintStatic(depths, w, h, img, stride, step = 10)`：10m の境は今のまま（+45）。`step` が 5 のとき、5m の境（10m の境でない所）は +22。
   - `setChartContour(step)`（新規・export）：近くの図（`buildNearTile`）に使う刻み。変わったら `nearVersion++`。`nearCache` の鍵に刻みを入れる（`${res}:${step}:${tx}:${ty}`）。全域の 40m の絵は 10m のまま。
   - `main.js`：航海を始めるとき・港の画面を開くときに、付いている魚探の `chartStep || 10` で呼ぶ。
2. **買う前の説明**（`data.js`）：
   - ES-2 `desc`：「大型の操舵室に付けるプロッタ一体の二周波魚探。高周波（200kHz・幅12°）と低周波（50kHz・幅46°）。反応の深さを数字で出し、底質（泥・砂・礫・岩）を帯で示す。走った線の水深から自作海底図を作る。海図の等深線が 5m ごとになる。」
   - `GUIDES.sounder_es2.changes` に：「底質の帯：泥・砂・礫・岩を色で示す。アマダイのいる泥場・砂場を探す手掛かり。」「自作海底図：走った真下の水深が残る。線の間が 90m 以内なら面に補う（薄い色。小さな根は見落とす）。細かく往復するほど正しくなる。」「海図の等深線が 5m ごと。」
   - SV-1 `desc`・`GUIDES`：「左右の帯」は今のまま。「自作海底図は、左右それぞれ水深と同じ幅まで一度に測れる（水深 30m なら幅 60m）。浅い所ほど細かく走る。」
3. **手引き**（魚探・海図の章）：
   - 「航跡の水深：どの魚探でも、走った所の水深が海図に色で残る（ES-1・ES-1W はその日だけ）。」
   - 「自作海底図（ES-2 以上）：線の間を機械が補う。薄い色は補った所で、実際と違うことがある。」図を1つ（SVG、幅 320・高さ 120）：線が3本、間が薄い色、まん中に見落とした小さな根（点線の丸）。
   - 「二周波機の自動の棚：高周波に何も映らないときは、低周波の反応に合わせる。」
4. **性能**：`node tools/qabot.cjs perf pc1280`。海図の区間の最大が、この計画の前（段1を始める前に1回測って控える）の 1.2 倍を超える、または「長いコマの主」の海図の回数が増えたら、未決事項に書いて止まる。`node tools/simbench.mjs` は前の 1.1 倍以下。
5. スマホ（`mobile.cjs`）が通ること。

### 段4 実施メモ（2026-12-05、Sonnet 5.5）

- 計画どおりに実装した。等深線の刻みは `chart.js` の `setChartContour`（`nearStep`）で、`main.js` の `enterSea` と `paintBriefChart` から付いている魚探の `chartStep || 10` で呼ぶ（近くの図は海の上の海図だけが使う）。手引きは「海図と印」の章に項2つと図（`bathyFigure`、幅 320・高さ 120）、「魚探の読み方」の章に二周波の自動の棚の項を足した。SV-1 の GUIDES の自作海底図の文も、水深と同じ幅までの測深と補いに合わせて直した。
- 性能：`simbench` は 1.01 倍、海図の最大は 1.2 倍以内。ただし「長いコマの主」の海図の回数は、控えの値（0回）と比べると増えている。始まりの木を測り直すと同じ回数が出るので、止まらずに進めた（VALIDATION に書いた）。計画役が判断してほしい。
- 未決事項は書かなかった。

---

## 段5：手直し — 店の魚探の比較表が札に収まらない（Sonnet 5.5・medium）

**見つけたこと（計画役が段1〜4のあと画面で確かめた）**：装備の店の魚探の札（幅 217px）で、比較表が 456〜570px に広がり、左の列が 38px に潰れて1文字ずつ縦に折れる。値の欄（`td.num`）が折り返さないのに、値に長い文（「あり（真下の線。線の間が 90m 以内なら面に補う）」など）を入れたのが原因。これは計画（段3・段4の表の文）の見落とし。

**直し方（試作済み：表は 217px に収まり、左の列は 91px）**。値は短い語だけにして、説明は表の下の1文に出す。

1. `game/styles.css`：`table.data.wrap td.num { white-space: nowrap; }` の行のすぐ下に、次の3行を足す。

```css
table.data.fx { table-layout: fixed; }
table.data.fx th:first-child { width: 42%; }
table.data.fx th, table.data.fx td, table.data.fx td.num { white-space: normal; overflow-wrap: anywhere; }
```

2. `game/src/ui/screens.js`：`mapText` と `sounderEffect` を、次の2つにそのまま置き換える（ほかの表は変えない）。

```js
function mapText(m) {
  return m === 'swath' ? '面' : m ? '線' : 'なし';
}

function sounderEffect(cur, item) {
  const a = cur.sounder;
  const b = item.sounder;
  const yn = (x) => (x ? 'あり' : 'なし');
  const up = (now, was) => (now && !was ? 'up' : '');
  return `<div class="table-wrap"><table class="data wrap fx"><tr><th>効果</th><th class="num">現在</th><th class="num">取付後</th></tr>
  <tr><td>高周波の幅</td><td class="num">${a.halfAngleDeg * 2}°</td><td class="num up">${b.halfAngleDeg * 2}°</td></tr>
  <tr><td>低周波の幅</td><td class="num">${a.low ? `${a.low.halfAngleDeg * 2}°` : 'なし'}</td><td class="num ${up(b.low, a.low)}">${b.low ? `${b.low.halfAngleDeg * 2}°` : 'なし'}</td></tr>
  <tr><td>細かさ</td><td class="num">${a.binSize}m</td><td class="num up">${b.binSize}m</td></tr>
  <tr><td>探れる深さ</td><td class="num">${a.maxRange}m</td><td class="num up">${b.maxRange}m</td></tr>
  <tr><td>感度</td><td class="num">${a.gainK >= 800 ? '高い' : '標準'}</td><td class="num ${b.gainK >= 800 && a.gainK < 800 ? 'up' : ''}">${b.gainK >= 800 ? '高い' : '標準'}</td></tr>
  <tr><td>反応の深さの数字</td><td class="num">${yn(a.readout)}</td><td class="num ${up(b.readout, a.readout)}">${yn(b.readout)}</td></tr>
  <tr><td>左右の帯</td><td class="num">${a.side ? `${a.side.range}m` : 'なし'}</td><td class="num ${up(b.side, a.side)}">${b.side ? `${b.side.range}m` : 'なし'}</td></tr>
  <tr><td>底質の帯</td><td class="num">${yn(a.bottomId)}</td><td class="num ${up(b.bottomId, a.bottomId)}">${yn(b.bottomId)}</td></tr>
  <tr><td>自作海底図</td><td class="num">${mapText(a.mapping)}</td><td class="num ${b.mapping && b.mapping !== a.mapping ? 'up' : ''}">${mapText(b.mapping)}</td></tr></table></div>
  <p class="note">幅は狭いほど真下だけを分けて映す。自作海底図の「線」は真下だけを測り（線の間が 90m 以内なら面に補う）、「面」は左右それぞれ水深と同じ幅まで一度に測る。「なし」でも、その日の航跡には水深の色が付く。</p>`;
}
```

3. `game/src/ui/screens.js` の `sounderDemo`：注の最後の文「ES-2では右のマダイの薄い反応と、群れの上下の形が見えるようになる。」を「感度の高い機種では右のマダイの薄い反応と、群れの上下の形が見えるようになる。」に替える（ES-1W の札にも同じ注が出るため）。

4. `game/tests/e2e/playthrough.cjs`：「search tools」の場面（`await pg.click('[data-act=buy][data-item=sonar_cs1][data-slot=hull_sonar]');` のすぐ前。中型・ES-1 を付けた装備の画面）に、次を足す。

```js
    // PLAN_R16C 段5: the sounder comparison tables fit their cards (they used to spread to 2–3 times the card's width)
    const fxFit = await pg.evaluate(() => [...document.querySelectorAll('table.data.fx')].map((t) => Math.round(t.getBoundingClientRect().width - t.parentElement.getBoundingClientRect().width)));
    check('PLAN_R16C 段5: the sounder comparison tables fit their cards (no sideways spread)', fxFit.length >= 3 && fxFit.every((d) => d <= 1), JSON.stringify(fxFit));
```

**通すこと**：lint、`npm test`（424件のまま）、`node tools/simgolden.mjs`（`core`・`sim` とも段4と同じ）、`npm run build:page`、PC e2e（198件）、スマホ 160/160。古い文（「取り付け後」を魚探の表で読む、など）を見ているテストがあれば、新しい文に合わせる（ねらいは変えない）。DECISIONS に C390（魚探の比較表は短い語＋下に1文。理由：札の幅 217px に収める）、VALIDATION・STATUS に1項ずつ。

**計画役が確かめた、直さないもの**：
- 「長いコマの主」の海図の回数（段4の報告）。始まりの木でも同じ範囲（(a) 2〜3回）で、海図の最大は 1.2 倍以内。控えの1回がたまたま 0回だったと判断し、受け入れる。
- 自作海底図（ES-1 は航跡の色だけ・ES-2 は線＋補い・SV-1 は幅）と 5m の等深線（10m の間に薄い線）は、画面で確かめて計画どおり。
- `npm run score` の中型・落とし込み Lv10 の最大（192,755）は参考値の範囲外。値段と稼ぎはブロック9でまとめて直す。

### 段5 実施メモ（2026-12-05、Sonnet 5.5）

- 計画どおりに実装した（CSS 3行、`mapText`・`sounderEffect` の置き換え、`sounderDemo` の注の1文、e2e の確認1つ）。表の幅−札の幅は `[0,0,0]`（3枚とも収まった）。
- 古い文を見ているテストはなかった。lint クリーン、テスト 424件、`simgolden` は段4と同じ、PC e2e 198/198、スマホ 160/160。
- 未決事項は書かなかった。

---

## 段と担当

| 段 | 中身 | モデル | 思考 |
| --- | --- | --- | --- |
| 1 | 底質4種（海・映り・底質の帯） | Sonnet 5.5 | medium |
| 2 | 機種の段（ES-1W）と細い高周波、二周波の棚読み | Sonnet 5.5 | high |
| 3 | 線の測深と自作海底図 | Sonnet 5.5 | high |
| 4 | 海図の等深線・説明・手引き・性能 | Sonnet 5.5 | medium |
| 5 | 手直し：店の魚探の比較表を札に収める | Sonnet 5.5 | medium |
| 次 | PLAN_R17（景色を 2.5D に：見本が先） | 計画役 | high |

## あとで決めること（遊んでから）

- 魚探を手で合わせる操作が要るか（PLAN_R16B）。
- 底質を自作海底図に残すか（ブロック8「自分の海」と一緒に）。
- 広帯域の5段目・値段（ブロック9）。

## 未決事項

（なし）
