# PLAN_R13 — 第13期の全体計画と、最初の4段

作成：2026-12-03（Opus 5.5）。もとになった文書：
- `docs/REQUESTS_R13.md`：ユーザーの答えと要望。
- `docs/EVAL_R13.md`：要検討4つを複数AIで評価したもの。
- `docs/DIRECTIONS_R13.md`：10パターン。

この計画は2部に分かれる。
- **全体の順番（ブロックA〜H）**。
- **最初の4段（ブロックA・B）の、そのまま作れる手順**。

ブロックC以降は中身に調査と設計が要るので、そのブロックに入る前に Opus が別の計画（PLAN_R14〜）を書く。

## 決まったこと（ユーザー、2026-12-03）

| # | 決定 | 中身 |
| --- | --- | --- |
| 1 | 借金スタートは小型和船 | 4役一致の評価を受けた。借入は始めの1回だけ。**借金の重さは難易度で選ぶ**（問1 c）：「やさしい」は軽い（4日前後で返せる）、「ふつう」は中くらい（10〜15日前後）。初日の朝に荒木船長の中型船に同乗する場面を入れる（評価の4役の共通条件） |
| 2 | 1季節の日数 | **暦を「1季節の日数から計算する形」に直し、5日と6日を試遊で比べて決める**（問2 c） |
| 3 | 区切り | R01「クリアや期限は作らない」を改める。**毎年の終わりに小さな寄り合い（旗を1枚ずつ）、3年目に本番の寄り合い、そのあとも続く**（問3 b） |
| 4 | 収支 | 1〜3を作ってから、逆算方式で値札と経費を作り直す（EVAL_R13 §4）。今の「1日30万・中型42万」は壊れている |
| 5 | 採用の向き | アカムツ（深場）・ヒラメ（泳がせ・落とし込みで掛かる程度）・タチウオの日中の曳き釣り型の専用漁（季節限定）・一級瀬は**固定の場所**とヒント・浜の評判（仕組みはこちらが提案）・マップを広く／島を小さく／細かい地形をリアルに・魚探のグレード×メーカー（デプスマッピングはグレードで付く／付かない）・ソナーの映り方を実物に・画面を製品の水準に |
| 6 | 没 | 遊ぶたびに場所が変わる一級瀬、氷・活け間・締め方、超大物、大物の3D演出（漁は量）。漁船のグラフィックの向上は「ある程度」まで |

引き継ぎ書 9.2「借入は加えない」は、決定1の範囲（始めの1回）で改める。記録は DECISIONS C303。

## 全体の順番

| ブロック | 中身 | 計画 | 作る |
| --- | --- | --- | --- |
| **A 土台** | 重さ（海図の細かい海底の絵を少しずつ作る）、成績表（`tools/scorecard.mjs`） | この文書の段1・2 | Sonnet |
| **B 暦** | 暦を1季節の日数から計算する形に。新しく始めるとき 15／6／5日 を選べる（試遊で比べる） | この文書の段3・4 | Sonnet |
| C 始まり・借金・寄り合い | 小型和船と借金（難易度で重さ）、初日の同乗、毎年の寄り合いと3年目の本番、評価の項目（完済・船の段・図鑑・浜の評判・水揚げ）、ホームに進み具合 | PLAN_R14（Opus・high。Bの試遊で日数が決まってから） | Sonnet |
| D 収支の作り直し | 情報だけで狙いを決めるボット → 逆算の値札（次の船は前の段の平均的な日の8〜12日分、中型と小型の差は約4倍）・経費（燃料が主）・腕前の必要尾数 | PLAN_R15（Opus・high） | Sonnet |
| E 機器のリアル | 魚探のグレード×メーカー（簡易・中級・高級・サイドビュー）、デプスマッピングをグレードで、魚探の反応を面白く、ソナーの映り方を実物に | Opus が実機の資料を調べてから計画 | Sonnet |
| F 魚種と漁法 | アカムツと深場の電動胴突き、ヒラメ、タチウオの日中の曳き釣り（実際の量と時期を調べる） | Opus が調べてから計画 | Sonnet |
| G マップの作り直し | 広く・島を小さく・海図を研究して細かい地形（小山・凸凹・突き出し）、固定の一級瀬とヒント（山立て）、浜の評判の仕組み。セーブの版が上がる最大の作業 | Opus（調査→計画、数段） | Sonnet |
| H 画面の製品化 | ホーム画面・フォント・枠・整理。デザインのレビュー役AIで前後を比べる | Opus（デザイン案→計画） | Sonnet |

**順番の理由**
- **A が最初**：重さは今いちばん体感に響く。成績表がないと、以後の変更が良くなったか悪くなったか測れない。
- **B が C より先**：寄り合いの間隔や借金の日数は、1季節の日数で変わる。
- **D は C の後**：船の段と借金が決まらないと、値札を逆算できない。
- **E・F・G は D の後**：魚探の品ぞろえは D の「段の間を埋める品」になる。新しい魚は D の値段の表に入る。G は最も大きいので、収支が落ち着いてから。
- **H は途中からいつでも入れられる**：ホーム画面は C の進み具合の表示と一緒に作ると無駄がない。C の計画で一部を入れる。

---

## 段1：海図の細かい海底の絵を、少しずつ作る（重さ） — Sonnet 5.5・medium

**問題**
- `src/ui/chart.js` の `nearStatic(cx, cy, halfW)`（123行目）は、船の周りの細かい海底の絵（10m か 20m のセル）を、窓から出るたびに**1回でまるごと**作り直している。
- 窓は見ている幅の2倍で、10m なら最大 約 400×400 セル。ここで1フレームに数百ms〜1秒止まる（qabot perf の「長い処理」の最大 609〜1028ms）。

**変えること（`src/ui/chart.js`）**

1. `nearStatic` と `staticNear` を消し、**タイルの置き場**に変える。
   - 1枚のタイルは **640m 四方**。10m なら64×64セル、20m なら32×32セル。
   - キーは `` `${res}:${tx}:${ty}` ``（`tx = Math.floor((x - AREA.X0) / 640)`、`ty = Math.floor(y / 640)`）。
   - セルの細かさの決め方は今と同じ：`halfW <= 2000 ? 10 : 20`。
2. 1枚を作る中身は、今の `nearStatic` の内側と同じ。
   - 各セルの真ん中で `isLand(x, y) ? -1 : baseDepthAt(x, y)` を出し、`paintStatic(depths, w, h, img)` で絵にする。
   - **`paintStatic` は右と下のセルを見て等深線を引く**（`depths[j*w + i+1]` と `depths[(j+1)*w + i]`）。継ぎ目に線の切れが出ないよう、深さは **右と下に1セル多く**（(w+1)×(h+1)）計算する。絵は内側の w×h だけを使う。
   - そのために `paintStatic` に「深さの配列の幅」を別に渡す引数 `stride` を足す。既定値は `w` で、今の呼び出しは変えない。
3. `export function nearTiles(cx, cy, halfW, budgetMs = 4)` を作る。
   - 見えている範囲（`cx ± halfW*1.3`、`cy ± halfW*1.3`）にかかるタイルを全部挙げる。
   - できていないタイルを、**船に近い順**に、`budgetMs` を超えるまで作る（1枚ごとに `performance.now()` で確かめる）。
   - できているタイルの一覧 `[{canvas, x0, y1, size}]` を返す。
4. 置き場の上限は **160枚**。超えたら、船から遠いタイルから捨てる。
   - 10m の640mタイル1枚は 64×64×4 ≒ 16KB。160枚で約2.6MB。
5. `paintBack` の、今 `nearStatic` を描いている所（866行目あたり）を書き換える。`nearTiles(...)` の各タイルを `ctx.drawImage(t.canvas, px, py, 640*scale, 640*scale)` で描く。
   - **まだできていない所は、下の40mの絵がそのまま見える**（今も下に描いている）。
6. 海図の背景の絵は、使い回すしくみがある（1055行目あたりで、測った水深の新しいタイルは1.5秒に1回まで背景へ取り込む）。
   - 同じように、**近くのタイルが新しくできたら `nearVersion` を1つ上げる**。
   - 背景を作り直す条件にこの数を入れる。作り直すのは **0.3秒に1回まで**。

**守ること**
- 港の海図（全域・1回だけ描く絵）は変えない。
- 見た目は今と同じ。継ぎ目に線や隙間が出ないこと。

**確かめ**
- `npm run lint`・`npm test`・`npm run build:page`・`npm run e2e`（海図の確認が全部通る）・`node tests/e2e/mobile.cjs`。
- 重さ：`node tools/qabot.cjs perf pc1280` を**ほかのテストと同時に走らせずに**実行する。
  - 結果の `tests/e2e/out/qa/perf-pc1280.json` の `cases[].perfBox` の「長い処理 … (最大 N ms)」で、**最大が全部 150ms 以下**であること（前は 609〜1028ms）。
  - 前後の数字を VALIDATION に書く。
- 目で確かめる：拡大した海図を走らせた画面を1枚撮る（`tests/e2e/out` の既存の海図の画面でよい）。継ぎ目が無いこと。
- 150ms に届かないとき：原因が `nearTiles` 以外（魚探・DOM など）なら段1は合格とし、次の候補として STATUS に書く。`nearTiles` が原因で2回直しても届かないなら、未決事項に書いて止まる。

**実施メモ（段1、2026-12-03）**
- `src/ui/chart.js`：`nearStatic`／`staticNear` を、640m タイルの置き場（`nearCache`・`nearTiles`・`buildNearTile`）に変えた。`paintStatic` に `stride`（既定 `w`）を足した。`nearStatic` を呼んでいたのは `paintBack` の1か所だけ。
- 背景の描き直しの条件に `nearVersion !== L.nv`（0.3秒に1回まで）を足した。`L.nv` は描く前の値を入れるので、途中でタイルができた回の次にもう1回描き直され、全部できると止まる。
- 結果：lint・テスト339件・e2e 169/169・mobile 156/156。`qabot perf pc1280` の最大の長い処理は 51〜108ms（前 609〜1028ms）。残りは 3D の描画。継ぎ目なし（目視）。

## 段2：成績表 `tools/scorecard.mjs` — Sonnet 5.5・medium

**ねらい**：変更のたびに同じ物差しで測り、前回と比べる（DIRECTIONS_R13 §0-2 の最初の一歩）。

**作るもの**：`game/tools/scorecard.mjs`（node だけで動く。ブラウザは使わない）。

1. 次を順に走らせ、数字を集める。どれも今ある道具の関数を import して呼ぶ。標準出力を読む形にはしない。関数が外に出ていない道具は、その道具に `export` を足す（動きは変えない）。
   - **シミュレーションの重さ**：`tools/simbench.mjs` の `fullGearVoyage` で、日38・一本釣り・(2000, 26500) を作る。60秒温めてから 600秒進め、0.1秒の1歩あたりの時間を集める。**平均・p99・最大（ms）**。これを3回やり、それぞれの中央値を取る。
   - **1日の稼ぎ**：`tools/econone.mjs` の一本釣り・小型和船・日 10,11,12,13・Lv1、と、落とし込み・中型漁船・同じ日・Lv10。**1日の売上・経費・純益の平均と最大**。
   - **探す時間**：`tools/playgoals.mjs` を seed 3つ（77, 101, 2026）で。今の出力の項目のうち「いい反応に出会うまでの分」「探していた分の割合」を取る（名前は playgoals の出力に合わせる）。
2. 結果を `game/docs-scores/YYYY-MM-DD-HHMM.json` に書く（日時は引数 `--stamp` で渡す。無ければ `new Date()`）。
   - 中身：`{ stamp, git: <git rev-parse --short HEAD の結果>, sim: {...}, econ: {...}, search: {...} }`。
   - フォルダ `game/docs-scores/` はコミットしてよい。
3. 1つ前の json があれば、差を Markdown の表で標準出力に出す。項目・前・今・差・良くなったか（重さと経費率は下がると良い、純益は目安の範囲 `--econ-range 30000,60000` に入ると良い）。
4. `package.json` に `"score": "node tools/scorecard.mjs"` を足す。

**守ること**：既存の道具の出力と動きは変えない（export を足すだけ）。走る時間は5分以内を目安にする。長すぎるときは playgoals の日数を減らし、何を減らしたかを出力に書く。

**確かめ**：`npm run lint`・`npm test`。`npm run score` を2回走らせ、2回目で差の表が出ること（数字はほぼ同じ）。VALIDATION に最初の成績を書く。

**実施メモ（段2、2026-12-03）**
- `tools/scorecard.mjs`（`npm run score`）を作った。`simbench.mjs` の `fullGearVoyage` と `econone.mjs` の新しい `econRows`（中身は元のまま関数に出しただけ。直接実行したときの出力は同じ）を import。探す時間は `playgoals.mjs` が実行時にそのまま動く作りで関数が出せないため、同じ測り方を `playbot.mjs` の `searchArea`・`fishArea` から組んだ（`playgoals.mjs` は変えていない）。
- 対応：「いい反応に出会うまで」＝ playgoals の C（近海以外の地点で「中」の反応まで、分の中央値）、「探していた割合」＝ D（`fishArea` の searchMin）÷ 操業時間。
- 時間：playgoals 既定の6日では1 seed だけで約5分、econ も1本約2分かかるため、sim の測定のあと econ 2本と search 3 seed を子プロセスで並べて走らせ（4コア）、search の日を 61,70 の2日に減らした（出力にも書く）。全体は約4分45秒。
- 差の表の「良くなったか」：重さ・経費率・いい反応まで は下がると良い、純益は `--econ-range`（既定 30000,60000）に入ると良い（落とし込み・中型漁船 Lv10 も同じ範囲で見るので、いまは範囲外と出る）。

## 段3：暦を「1季節の日数」から計算する形に（コア） — Sonnet 5.5・high

**ねらい**：1季節の日数 `SEASON_DAYS` を 15・6・5 から選べるようにし、どの値でも暦・潮・水温・旬・天気・群れの滞在がつじつまを保つようにする。**今の15日の動きは1つも変えない**（既存のテストがそのまま通る）。

**1. `src/core/calendar.js`**
- `export let SEASON_DAYS = 15; export let YEAR_DAYS = 60;` にし、`export function configureCalendar(seasonDays)` を足す。
  - 受け付けるのは 15・6・5 だけ。ほかは15。
  - 中で `SEASON_DAYS = n; YEAR_DAYS = 4 * n;` を代入する。ES モジュールの live binding なので、import した側にも新しい値が見える。
  - `export function calendarDays()` は今の `SEASON_DAYS` を返す。
- `export function scaleDays(n15)` を足す：15日の季節で書いた日数を、今の季節の長さに直す。`Math.max(1, Math.round(n15 * SEASON_DAYS / 15))`。
- `dateOf(day)`：
  - `SEASON_DAYS === 15` のときは今の式のまま。
  - それ以外は、実際の日に直す。
    - `span = 365 / YEAR_DAYS`、`real = 91 + Math.floor(yearDay(day) * span + span / 2)`（365を超えたら365を引く）。
    - 月と日は、平年の月の日数の表 `[31,28,31,30,31,30,31,31,30,31,30,31]` で出す。
    - 返り値に `period`（上旬＝日 ≤10、中旬 ≤20、下旬）を足す。
- `realDayOfYear(day)`：15日のときは今の式。それ以外は上の `real` と同じ値。
- `calendarOf(day)`：
  - `part` を `['はじめ','なかば','おわり'][Math.min(2, Math.floor((dayOfSeason - 1) * 3 / SEASON_DAYS))]` にする（15日では今と同じ）。
  - `dateLabel` は、15日なら今のまま `${month}月${date}日ごろ`、それ以外は `${month}月${period}`（例「4月中旬」）。
  - `label` も同じ規則にする。
- 冒頭の注釈を、季節の日数が選べることに書き直す。

**2. `src/core/data.js`**
- `TIDE_CYCLES` を足す。`TIDE_CYCLE` は残し、`TIDE_CYCLES[15]` と同じ物にする。
  - `TIDE_CYCLES = { 15: <今の15個>, 6: [['大潮',0.34],['中潮',0.25],['小潮',0.14],['長潮',0.09],['若潮',0.12],['中潮',0.24]], 5: [['大潮',0.34],['中潮',0.25],['小潮',0.14],['若潮',0.11],['中潮',0.24]] }`
- `TIDE_OFFSETS = { 15: 10, 6: 4, 5: 3 }`：どの長さでも1日目は「大潮の前の中潮」になる。
- `HW_STEP = { 15: 3000, 6: 7452, 5: 8942 }`：1日あたり満潮が遅れる秒数。15日は今の50分。ほかは `TIDE_PERIOD / 周期の日数` を丸めた値。

**3. `src/core/sea.js`**
- `tideOfDay(day)`：
  - `const n = calendarDays(); const cyc = TIDE_CYCLES[n]; return cyc[(((day + TIDE_OFFSETS[n]) % cyc.length) + cyc.length) % cyc.length];`
- 満潮の時刻（677行目 `day * 50 * 60`）を `day * HW_STEP[calendarDays()]` にする。
- `seasonalTemp`：数日の揺れ `day / 2.5` を、`(day * 15 / SEASON_DAYS) / 2.5` にする（1日が表す実際の日数に合わせる。15日では同じ）。
- `rawTemp`：`SEASON_SCRIPT` の `waterTemp` は **15日のときだけ**使う。それ以外は `seasonalTemp`。
- `seasonOf`：
  - 15日は今の式のまま（2日前との差 ÷2、判定 ±0.12）。
  - それ以外は、1日前との差を `trend` にし、判定を `0.12 * 15 / SEASON_DAYS` にする。
  - `nokkomi` も同じ判定を使う。
  - `trend` の値は「1日あたり」のままでよい。
- `typhoonOn`：
  - 範囲を `lo = Math.round(21 * YEAR_DAYS / 60)`、`hi = Math.round(29 * YEAR_DAYS / 60)` にする。
  - 開始日を `lo + Math.floor(hashFloat(...) * (hi - lo))` にする。
  - 続く日数は、15日なら2日、それ以外は1日（`start` の日だけ）。
- コメント「a season has only 15 days」を「数日しかない」に直す。

**4. `src/core/season.js`**
- `episode(seed, key, d, minLen, spread, pPresent)` の中で、`minLen` と `spread` を `scaleDays` で直してから使う（`minLen = scaleDays(minLen); spread = scaleDays(spread);`）。15日では同じ値。
- `madaiSchool` の作り直しの間隔 `Math.floor(d / 6)`（854行目）を `Math.floor(d / scaleDays(6))` にする。
- ほかに日数をそのまま書いている所（`d / 数`・`d % 数`・滞在の日数）を grep で探し、同じく `scaleDays` で包む。何を直したかを段の終わりの報告に並べる。
- **`SEASON_SCRIPT` の魚（アジ・サワラの場所）は、どの長さでもそのまま使う**（序盤の教え）。

**5. `src/core/almanac.js`**：`usualAbundance(sp, day + 7)` を `day + scaleDays(7)` にする。

**6. `src/core/review.js`・`profile.js`**：`/ 60` の直書きを `YEAR_DAYS` にする（`profile.js` 118行目）。`YEAR_DAYS * 50` はそのまま。

**7. テスト `tests/calendar-days.test.js`（新規）**
- 各 `n` ∈ {15, 6, 5} で `configureCalendar(n)` し、終わったら必ず `configureCalendar(15)` に戻す（`after` / `finally`）。
- 確かめること：
  - 季節が `n` 日ごとに 春→夏→秋→冬→春 と変わる。
  - `dateOf` の月が1年で4月→3月の順に進む。
  - `tideOfDay` が `n` 日ごとに同じ並びをくり返し、1日目が「中潮」。
  - 台風の日は、どの年もその年の 0.33〜0.5 の範囲にある（seed 77 の5年分）。
  - `seasonOf` の「水温の上がる時期」が春に少なくとも1日ある（n=5・6、seed 77・101 の1年目）。
  - `episode` の滞在が `scaleDays` で縮む：アジの群れの id が `n=5` では1〜3日で変わる（seed 77、30日分の範囲）。
  - **15日の今のテストが全部そのまま通ること**（既存の 339 件）。

**確かめ**：`npm run lint`・`npm test`（全部）。`node tools/simgolden.mjs` があれば、15日の結果が前と同じであること。

**止まる条件**：日数の直書きが、上で挙げた以外の所で遊びの結果を大きく変えていて、`scaleDays` で包むかどうか判断がつかない場合。そのときは未決事項に書いて止まる。

**実施メモ（段3、Sonnet 5.5、2026-12-03）**
- 計画どおりに `calendar.js`（`configureCalendar`・`calendarDays`・`scaleDays`、`dateOf` の `period`）、`data.js`（`TIDE_CYCLES`・`TIDE_OFFSETS`・`HW_STEP`）、`sea.js`（潮・満潮・水温の揺れ・季節判定・台風）、`almanac.js`、`profile.js` を直した。`review.js` には `/ 60` の直書きはなく、すでに `YEAR_DAYS` だった（変更なし）。
- **`scaleDays` で包んだ所**
  - `season.js` `episode()`：`minLen`・`spread`（イサキなど `episode()` を使う滞在すべて）
  - `season.js` `madaiSchool` の乗っ込みの作り直し：`Math.floor(d / scaleDays(6))`
  - `season.js` `ajiEpisode`（3＋6）、`sawaraWave`（2＋5）、`madaiEpisode`（4＋7）、青物の滞在（2＋4、`blueSchools`）、イカの滞在（3＋5、`squidSchools`）：`scaleDays(最小) + floor(h * scaleDays(幅))`
  - `almanac.js`：`usualAbundance(sp, day + scaleDays(7))`
  - `sea.js`：水温の数日の揺れ `(day * 15 / SEASON_DAYS) / 2.5`（計画どおり）
- 計画にないこと：`makeDayConditions` の台本水温も15日のときだけ（C314）、`reports.js`・`trial.js` の記憶のキーに季節の日数（C315）。包まなかった直書きの一覧は C316。
- 確かめ：15日の結果は前と完全に同じ（`simgolden` の4本、3 seed × 400日の暦・潮・天気・水温・旬・群れの指紋、`npm run score` の収支と探す時間）。

## 段4：新しく始めるとき季節の日数を選ぶ（画面・セーブ） — Sonnet 5.5・medium

**1. セーブ（`src/core/save.js`・`profile.js`）**
- `SAVE_SCHEMA` を 15 にする。
- `migrateProfile14to15`：古いセーブは `p.seasonDays = 15`（**今までどおりの暦で続く。日付の写し替えはしない**）。
- `createProfile` に `seasonDays` を足す。受け付けるのは 15・6・5、既定は 15。
- 読み込んだプロファイルの `seasonDays` が 15・6・5 以外なら15にする。

**2. 暦を合わせる場所（`src/ui/main.js`）**
- プロファイルを読み込んだ直後・新しく作った直後・試遊用セーブに切り替えた直後に、`configureCalendar(app.profile.seasonDays || 15)` を呼ぶ。
- 海の上から再開するときは、航海を作り直す前に呼ぶ。
- テスト用の `window.__ryoshi` に `calendarDays()` を出す。

**3. 新しく始める画面**
- 難易度を選ぶ所の下に「季節の長さ（試し中）」を置き、3つから選ぶ。
  - 「15日（今まで・1年60日）」**既定**
  - 「6日（1年24日）」
  - 「5日（1年20日）」
- 説明は1行：「短いほど季節が早く巡ります。いま試しているところで、あとで1つに決めます。」
- 選んだ値は `createProfile({ seasonDays })` に渡す。

**4. 画面の文言**
- `screens.js` 319行目「（全15日）」→ `（全${SEASON_DAYS}日）`。
- `main.js` 2010行目の日付を選ぶ（試遊）の「季節の何日目」の選択肢の数 15 → `SEASON_DAYS`。
- `screens.js` 1102・1103行目の `/ 60` → `YEAR_DAYS`。
- ほかに「15日」「60日」の直書きの文言がないか grep し、暦に関わるものは同じように直す。手引き（`manual.js`）に暦の日数が書いてあれば、「季節の長さは始めるときに選べる」に直す。

**5. e2e**
- `tests/e2e/playthrough.cjs` に1つ足す。新しく始める画面で「5日」を選んで始めると、`__ryoshi.calendarDays() === 5`。港の季節の欄が「（全5日）」で、日付が「4月上旬」の形。終わったら今の流れに戻す（以後のテストは15日のまま）。
- 既存の e2e・mobile は既定の15日なので変わらない。

**確かめ**：`npm run lint`・`npm test`・`npm run build:page`・`npm run e2e`・`node tests/e2e/mobile.cjs`。STATUS・DECISIONS・VALIDATION を書く。アーティファクトを同じ URL で公開し直し、**ユーザーに 5日と6日を試してもらう**（どちらに決めるかはユーザー。決まったら既定をその値にし、選ぶ所を消すのは PLAN_R14 の最初の段で）。

**実施メモ（段4、Sonnet 5.5、2026-12-03）**
- 計画どおり。セーブ版15（`migrateProfile14to15`、`createProfile({ seasonDays })`、不正値は15）、画面の「季節の長さ（試し中）」、`configureCalendar` の呼び出し、文言、e2e 1件。
- **`configureCalendar` の呼び出し場所**：`main.js` の `commit()` の先頭（新規作成・試遊用セーブ・自分の進行に戻す・日付を選ぶ・読み込みはすべてここを通る）と、起動時の読み込み直後（海の上から再開する前）。`app.profile =` はこの2か所だけ。`window.__ryoshi.calendarDays` も出した。
- 計画にない直し：潮回りのタブの日数と説明、タイトル・手引き・「日付を選ぶ」の直書き、収支の `/ 60`（`YEAR_DAYS`）。試遊用セーブを版15で作り直し。C320〜C323。
- 確かめ：lint・テスト 354件・build:page・e2e 170/170・mobile 156/156。
- 次：ユーザーが5日と6日を試す。アーティファクトの公開し直しはユーザーが行う。

## 追加の段（ユーザーの試遊の指摘、2026-12-05）

ブロックC（PLAN_R14）の前に入れる。ユーザーの言葉：「入らない魚はリリース」「ベイトが映ったら100%つく、落とせばほぼ当たる。反応は出ているけど付かないとき、いい反応でバリバリ付くとき、食う魚がいるかどうかで当たりの回数が変わる、を入れたい。弱くしすぎる必要はない」。**落とし込みの強さそのもの（1日の稼ぎ）はブロックDで直す。ここで変えるのは「ムラ」だけ。**

## 段5：魚倉に入らない魚はリリースする（コア） — Sonnet 5.5・high

**今の作り**：魚が掛かる瞬間に「魚倉の空き ≥ その群れの魚の一番重い大きさ」を確かめ、足りなければ掛けない（`holdBlocked`）。掛かっている魚がいなくなると `hold_full` で操業が止まる。

**変えること**

1. **掛かる瞬間の確かめをやめる**。`src/core/fishing.js` の2か所（`room < maxFishKg(world.schools[d.best].species)` の分岐）、`src/core/troll.js`（`room < maxFishKg(...)` の分岐）、`src/core/longline.js`（`ctx.roomKg() < fishMax` の分岐）を消す。`holdBlocked` の数え方と、それで `hold_full` にする行（fishing.js・troll.js の末尾）も消す。統計の欄 `holdBlocked` は 0 のまま残してよい（古いセーブ・日誌との互換）。
2. **取り込みの瞬間に1尾ずつ確かめる**。`ctx` に `keep(fish[])` を足す（`src/core/voyage.js` の ctx を作る所と、延縄の ctx）。中身：魚を順に見て、`v.hold.kg + f.kg <= v.capacityKg` なら残す（`landFish` と同じ足し方で魚倉に入れる）。入らなければ `returnFish(world, f)` で群れに返す。返り値は `{ kept: [...], released: [...] }`。**順に見て、入らない魚は飛ばし、あとの小さい魚が入るなら入れる**。
   - `fishing.js` の `unhook`、`troll.js` の取り込み、`longline.js` の `land` で、今 `ctx.onLand(fish)` を呼んでいる所を `const { kept, released } = ctx.keep(fish)` に変える。`op.landed`・`landedBy`・`landedKg`・`landedCount`・`landings` は **kept だけ**を数える。
   - `released` は `op.stats.released`（尾数）と `op.stats.releasedKg` に足す（延縄は `set.released`）。`ctx.keep` が無い呼び出し（古いテストなど）のために、無ければ今までどおり `ctx.onLand(fish)` を呼ぶ形にしてよい。
3. **止まる条件**（`fishing.js`・`troll.js`。延縄は止めない＝揚げ終わるまで続け、入らない魚は返す）：
   - 取り込みのあと、`capacityKg − hold.kg` が「その漁法の狙う魚（`methodSpecies(method)`）のいちばん小さい大きさの kg」より小さい → `requestStop(op, 'hold_full')`。
   - **入った魚が1尾もない取り込みが5回続いた** → `requestStop(op, 'hold_full')`（数える欄 `op.stats.releaseStreak`。1尾でも入ったら 0 に戻す）。
4. **知らせ**（`voyage.js`）：リリースがあった取り込みごとに1行。「魚倉に入らないので、ブリ1尾（約9kg）をリリースした（残り3.4kg）」。複数の魚種なら「アジ3尾・サバ1尾」の形。種類は `warn` にしない（ふつうの知らせ）。`hold_full` で止まったときの知らせは今の1行のまま（「魚倉が満杯です（残り…）」。5回続いて止まったときは「魚倉に入る大きさの魚が掛からないので、操業を止めました（残り x.xkg）。」）。
5. **日誌**：操業の記録（`voyage.js` で op から log を作る所）に `released`（尾数）を足す。操業終了の知らせの末尾に、あれば「（リリース N尾）」。操業日誌の画面には出さなくてよい。
6. `roomKg(v)`（voyage.js）は残す（画面が使う）。

**守ること**
- 魚倉は **絶対に容量を超えない**（CLAUDE.md の「Catch ≤ … hold space」）。
- リリースした魚は群れに戻る（群れの残り＋魚倉＋掛かっている魚の合計は変わらない）。
- 乱数：`takeFish` は今までも掛かる瞬間に呼んでいる。順番は変えない。魚倉に余裕がある間の結果（`tools/simgolden.mjs`）は**前と同じ**であること。

**テスト**（`tests/release.test.js` 新規＋既存の直し）
- 一本釣り：アジだけの濃い群れ、魚倉の容量を小さく（例 3kg）して操業 → 魚倉は 3kg を超えない・残りはアジのいちばん小さい大きさ未満・`released > 0`・`endReason === 'hold_full'`・群れの数＋魚倉の数が最初と同じ。
- 落とし込み（または泳がせ）：ブリの l だけの群れ、空き 5kg → 1尾も入らず、5回のリリースのあと `hold_full` で止まる・魚倉の kg は変わらない。
- 曳縄・延縄：容量が小さいとき、魚倉が容量を超えない・`released > 0`。
- 既存：`tests/catch.test.js:70`・`tests/troll.test.js:54`（`hold_full`）と `tests/longline.test.js:102`（`holdBlocked > 0`）を新しい動きに合わせる（延縄は `set.released > 0` を確かめる）。
- `npm run lint`・`npm test`・`node tools/simgolden.mjs`（前と同じ）・`npm run build:page`・`npm run e2e`・`node tests/e2e/mobile.cjs`。

**止まる条件（計画として）**：`keep` を入れる場所が上の3つ以外にもあり（例：イカ釣り・根魚の別の取り込み）、同じ形で入れてよいか判断がつかないとき → 同じ形で入れてよい（魚倉を超えないことが目的）。それでも決められない作りの違いがあれば未決事項へ。

### 段5 実施メモ（2026-12-05）

- 計画どおり。`keep` は `voyage.js` の `keepFish`（`ctx` に足した。延縄も同じ ctx）。取り込みの共通部分は `fishing.js` の `takeAboard`（`ctx.keep` が無ければ `onLand`）と `checkHoldFull`（止める判定。取り込みの直後だけ）。止まる理由は `op.holdStopWhy`（'room' か 'streak'）で、終了の知らせの文を分ける。
- 計画に書いていなかった直し：`tests/oyogase.test.js` の「魚倉が小さいと掛けない」テスト（計画の一覧にない）も新しい動きに合わせた。止める判定を「取り込みのあと」だけにした（C331）。
- 魚の単位は種ごと（ブリ1本・アジ3尾）、操業終了の末尾の「（リリース N尾）」は尾。延縄は揚げ縄のあいだ1尾ごとに1行の知らせ（100本を揚げて全部入らないと行が多い。気になれば次の機会にまとめる）。
- `simgolden` は前と同じ。lint・テスト 358・e2e 171/171・mobile 156/156。

## 段6：落とし込みのムラ（ベイトの付き・時合） — Sonnet 5.5・high

**測った今の姿**（`tools/otoprobe.mjs` として残す。もとは seed 77・101・2026、1〜60日目の偶数日、6・9・12時、近海（x 0〜3000・y 0〜3000）のベイトの群れ 3,535 個。群れの中心から 12m の所）
- サビキにベイトが付く速さ：**どの群れでも 12〜22秒、4分以内に付く見込みは 100%**（濃さの半分の値 `half` 0.0008 に対して、濃さの中央が 0.0034 と高く、いつも頭打ち）。
- 大物の当たり（ベイトを付けて底で 8分待つ間に食う見込み）：群れの 75% は 30% 未満、9% は 90% 以上。**つまり当たりのムラはすでにある。** ユーザーが見たのは、序盤の台本で北の瀬に濃いアジと大物がそろう「一番上の 9%」。

**変えること（`src/core/data.js` の `METHODS.otoshikomi` と `src/core/fishing.js`）**

1. **ベイトの付き**（`fishing.js` の `case 'sabiki'`）：
   - 式を `sb.rateMax * stream * shapeK * baitAct * (d.total / (d.total + sb.half))` にする。`baitAct = activityAt(world, world.schools[d.best], t)`（ベイトの群れ自身の食い気：潮の局面・時間帯・水温・その日の機嫌。0.04〜2）。
   - `sabiki.rateMax` 0.05 → **0.04**、`sabiki.half` 0.0008 → **0.015**。
   - 目安（`otoprobe` で確かめる）：4分以内に付く見込みが **30% 未満の群れが 10〜18%**、**90% 以上の群れが 40〜52%**、付くまでの時間の中央が **90〜160秒**。外れたら `half` だけを 0.010〜0.020 の間で動かして合わせる（`rateMax` は動かさない）。
2. **大物の当たり**（`fishing.js` の hold の段、`method.sabiki` のときだけ）：
   - 式を `method.biteRateMax * Math.pow(act, method.actPow || 1) * (d.total / (d.total + method.densityHalf))` にする（`actPow` はほかの漁法には付けない＝今までどおり）。
   - `METHODS.otoshikomi`：`biteRateMax` 0.02 → **0.010**、`densityHalf` 0.00005 → **0.00001**、`actPow: 1.5` を足す。
   - 目安（`otoprobe`）：8分以内に食う見込みが **30% 未満の群れが 65〜75%**、**90% 以上が 9〜13%**。濃い所（密度 1e-4）で食い気 1 のとき約 110秒に1回、食い気 0.5 のとき約 310秒に1回（今は 75秒・150秒）。
3. **付かないときの知らせ**：`sabikiMiss`（4分付かずに魚探を見直す）が起きたとき、1つの操業で最初の1回だけ「ベイトの反応はあるが、サビキに付かない（反応が薄いか、食い気がない）。」を出す（`voyage.js`。操業の統計 `sabikiMiss` が 0→1 になった歩で）。
4. **画面の言葉**：操業の窓の「落とし込みの手順」と手引きの落とし込みの章に1行ずつ。「反応が濃く、底から立ち上がる柱はよく付く。薄い反応・散った反応・食い気のない時間は、映っていても付かないことがある。」「ベイトが付いても、下に食う魚がいなければ当たらない。潮が動く時合に当たりが増える。」（今ある文と重なる所は置き換える）。
5. `tools/otoprobe.mjs`：上の測り方をそのまま道具にする（引数なしで、今の式と数字での「ベイトの付き」「大物の当たり」の分布を1行ずつ出す）。式は `fishing.js` と同じものを `data.js` の数字から計算する。

**テスト**
- 既存の落とし込みのテスト：理想の場面を作っているもの（ベイトの群れを置いて釣れることを確かめる）は、ベイトの群れに `activityOverride: 1` を付け、濃さが足りなければ群れを濃くして意図を保つ。釣れる尾数の期待値は、新しい数字で測り直した値に直す（直した値と前の値を VALIDATION に書く）。
- 新規 `tests/otoshikomi-mood.test.js`：(a) 同じ群れで `activityOverride` 0.1 と 1.5 を比べ、付くまでの時間が大きく違う（0.1 は 240秒で付かない回が多い）。(b) 薄い群れ（密度 0.001 前後）と濃い群れ（0.05 前後）で付く速さが違う。(c) 大物の食い気 0.3 と 1.5 で当たりの数が 5倍以上違う。
- `npm run lint`・`npm test`・`npm run build:page`・`npm run e2e`・`node tests/e2e/mobile.cjs`。`node tools/econone.mjs otoshikomi 1,2,3,4 1 skiff_1` と `handline` の前後を VALIDATION に書く（落とし込みの平均が前の 0.6〜1.3倍に収まること。外れたら数字は変えずに、結果を未決事項に書いて止まる）。

## 段と担当

| 段 | 中身 | モデル | 考える深さ |
| --- | --- | --- | --- |
| 1 | 海図の細かい海底をタイルで少しずつ（重さ） | Sonnet 5.5 | medium |
| 2 | 成績表 `scorecard.mjs` | Sonnet 5.5 | medium |
| 3 | 暦を季節の日数から計算する形に（コア） | Sonnet 5.5 | high |
| 4 | 始めるときに季節の日数を選ぶ（画面・セーブ版15） | Sonnet 5.5 | medium |
| 5 | 魚倉に入らない魚はリリース（コア） | Sonnet 5.5 | high |
| 6 | 落とし込みのムラ（ベイトの付き・時合） | Sonnet 5.5 | high |
| 次 | PLAN_R14（ブロックC：始まり・借金・寄り合い） | Opus 5.5 | high |

## 未決事項

（まだない）
