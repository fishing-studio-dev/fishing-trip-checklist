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

### 段6 実施メモ（2026-12-05）

- 計画どおりの数字で実装した（`rateMax` 0.04・`half` 0.015・`biteRateMax` 0.010・`densityHalf` 0.00001・`actPow` 1.5）。`otoprobe` の目安（付き 13%／46%／中央125秒、当たり 70%／11%、110秒／311秒）にすべて収まったので `half` は動かしていない。
- 計画の「偶数日」は、3,535個になる奇数日（1・3・…・59）が正しい。`tools/otoprobe.mjs` は奇数日で書いた。
- 付かないときの知らせ・操業の窓の手順の一行・手引きの二文を入れた。窓の一行は「ベイトの付き」の文（始めるのを止めない `note` の項目）、手引きは付きと当たりの二文。
- 既存テストは `tests/round4.test.js` の1件だけ直した（ベイトの群れを10倍に濃く・食い気1。VALIDATION）。
- **`econone` の落とし込みが目安（前の0.6〜1.3倍）を外れた（1.51倍）ので、計画のとおり数字は変えずに止まった。未決事項に書いた。**

## 段6b：落とし込みの数字の決め直し・延縄のリリースの知らせ — Sonnet 5.5・medium

**未決事項1の決め（2026-12-05）**：段6の数字のうち、大物の当たりの2つを決め直す。ベイトの付き（`sabiki`）と `actPow: 1.5` はそのまま。

- `METHODS.otoshikomi.biteRateMax` 0.010 → **0.012**、`densityHalf` 0.00001 → **0.00002**。
- 理由：段6の数字は「密度の半分の値」を下げすぎて、中くらいの濃さの群れで前の約2倍食うようになり、1日の稼ぎが1.5倍に上がった（ユーザーの「落とし込みが強い」と逆向き）。元の式（0.02・0.00005）に戻すと、ベイトが付きにくくなった分だけ下がって約0.5倍になる。その間を測って決めた。
- 測った値（`econone otoshikomi`、Lv1・小型和船、seed 77、1日の手取り）：

| 数字（当たりの上限・半分の値・食い気のべき） | 1〜4日目の平均 | 1〜7日目 | 1〜12日目 |
|---|---|---|---|
| 段5まで（前） | 8,855 | 12,418 | 6,701 |
| 段6（0.010・1e-5・1.5） | 13,397（1.51倍） | 19,183（1.54倍） | 10,384（1.55倍） |
| 元の式（0.02・5e-5・1.5） | 7,319 | 5,453（0.44倍） | 2,306 |
| 0.014・3e-5・1.5 | 8,828 | 8,004（0.64倍） | 3,863 |
| 0.011・1.5e-5・1.5 | 12,335 | 14,546（1.17倍） | 7,680 |
| **0.012・2e-5・1.5（採用）** | **9,554（1.08倍）** | **12,440（1.00倍）** | **6,451（0.96倍）** |

- 採用した数字の `otoprobe`：ベイトの付きは変わらず（30%未満 13%・90%以上 46%・中央125秒）。大物の当たりは 30%未満 74%・90%以上 10%（目安 65〜75%・9〜13% の内）。密度 1e-4 で食い気1のとき100秒に1回、食い気0.5のとき283秒に1回。

**やること**
1. `src/core/data.js`：上の2つの数字。横の説明（コメント）はそのまま。
2. `tests/otoshikomi-mood.test.js`・`tests/round4.test.js` など、数字に寄った期待値が落ちたら、意図（食い気0.3と1.5で当たりが5倍以上違う等）を保って直す。
3. **延縄のリリースの知らせをまとめる**：延縄は揚げている間、1尾ごとの「魚倉に入らないので…リリースした」を出さない（`ctx.keep(fish, { quiet: true })` の形で `keepFish` に伝える）。操業の終わりの知らせの「（リリース N尾）」は今のまま。ほかの漁法は今のまま1回の取り込みごとに1行。テスト1件（延縄で魚倉が小さいとき、リリースの知らせが0行で、終わりの知らせに「リリース」が入る）。
4. `docs/VALIDATION.md` の段6の節に、上の表と採用した数字を書く。`docs/DECISIONS.md` に1行（落とし込みの当たりの数字の決め直し）。`docs/PLAN_R13.md` の未決事項1に「解決」と書く。
5. `npm run lint`・`npm test`・`node tools/simgolden.mjs`（落とし込みの行だけ変わる。値を VALIDATION に）・`npm run build:page`・`npm run e2e`・`node tests/e2e/mobile.cjs`。

### 段6b 実施メモ（2026-12-05）

- 計画どおり実装した（`biteRateMax` 0.012・`densityHalf` 0.00002。延縄は `ctx.keep(fish, { quiet: true })`）。数字に寄った既存テストは落ちず、直していない。
- 測り直し：`econone otoshikomi 1,2,3,4` 9,555（計画の表 9,554）。`otoprobe` は計画の値と同じ（74%・10%・100秒／283秒）。`simgolden` は段6と同じ。
- 新しいテスト1件（`tests/release.test.js`）。lint・テスト 362・e2e 171/171・mobile 156/156。

## 段7：小型和船の区域（岸沿い）に漁場を足す — Sonnet 5.5・high

**ユーザーの言葉**：「小型和船で行けるエリアが狭すぎる。距離的に現実的な線引きなら、この中にもう少しポイントを増やした方がいい。中型を買うまでが長いので、そこまでに遊び尽くすと離れてしまう」。

**調べたこと（2026-12-05）**
- 線（港から北へ3km）は、全長7.5mの小型和船として妥当。**線は変えない。** 東西には線がなく、岸沿いに東西24km走れる。
- しかし魚の付く場所は港前の3km四方（x 0〜3000）と、西へ9kmの南西の浅瀬だけ。x −3000〜0、x 3600〜13500 の岸沿いは何もない斜面。港の海図も x −300〜3300 しか映さない。
- 港から4kmより遠い群れは、距離に応じて大きくなる（`applyZoneLuck`。9kmで並の日 約4.5倍）。岸沿いの遠い場所も同じ扱いになる（「遠いぶん濃い」。変えない）。
- `season.js` の表は、**末尾に足すだけなら今ある群れの場所と数は変わらない**（`SAWARA_ZONES` だけは例外で、足すと変わる）。`MADAI_GROUNDS` は `far: true` を付けて足せば松じいの話も変わらない。`BANKS`（`sea.js`）に足した瀬は、水深・岩・`HOLDS`・海図の名前・`areaNameAt` が自動で付く。

**足す場所（7つ。名前は架空）**

| 場所 | 中心 (x, y) | 今の水深 → 足したあと | 港から | どんな所 |
|---|---|---|---|---|
| 西の漁礁 | (−1500, 1750) | 42m（漁礁の上 35〜40m） | 3.4km | 砂地に漁礁6つ。アジ・イサキ・マダイ・根魚 |
| 黒瀬 | (−3250, 2450) | 41m → 頂上 約18m | 5.3km | 西の岬の沖の瀬。根魚・イサキ・青物 |
| 二子瀬 | (4650, 2350) | 62m → 台 約34m、頭2つ 約21m・24m | 3.9km | 深みに立つ瀬。アジ・青物・アラ |
| 東の砂場 | (4600, 950) | 34m（そのまま） | 3.2km | 砂地。シロアマダイ・マダイ（延縄） |
| 東の深み | (5600, 2800) | 69m（そのまま） | 4.9km | 泥底。アカアマダイ（延縄）・夜のイカ |
| 烏帽子瀬 | (6850, 2150) | 44m → 頂上 約20m | 5.7km | 東の岬の沖の尖った瀬。根魚・イサキ・青物 |
| 松原沖 | (9700, 2350) | 43m（こぼれ瀬の上 33〜37m） | 8.5km | 東の岬の先。こぼれ瀬5つ。遠いぶん濃い |

ほかに、名前のない根を4つ（魚探で見つける用）。

### 変えること

**1. `src/core/sea.js`**

a. `BANKS` の**末尾**に3つ足す：
```js
  // 段7: the reefs of the small boat's coast (appended)
  { id: 'kurose', name: '黒瀬', x: -3250, y: 2450, rx: 380, ry: 200, axisDeg: -35, h: 22 },
  { id: 'futago', name: '二子瀬', x: 4650, y: 2350, rx: 420, ry: 260, axisDeg: -26, h: 28 },
  { id: 'eboshi', name: '烏帽子瀬', x: 6850, y: 2150, rx: 220, ry: 180, axisDeg: 30, h: 24 },
```

b. `STRUCTURES` の**末尾**に17個足す：
```js
  // 段7: the small boat's coast (appended)
  { id: 'wg1', kind: 'gyosho', x: -1650, y: 1580, r: 17, h: 5 },
  { id: 'wg2', kind: 'gyosho', x: -1480, y: 1640, r: 16, h: 5 },
  { id: 'wg3', kind: 'gyosho', x: -1330, y: 1770, r: 18, h: 6 },
  { id: 'wg4', kind: 'gyosho', x: -1570, y: 1830, r: 16, h: 5 },
  { id: 'wg5', kind: 'gyosho', x: -1710, y: 1920, r: 17, h: 6 },
  { id: 'wg6', kind: 'gyosho', x: -1390, y: 1960, r: 16, h: 5 },
  { id: 'fn1', kind: 'ne', x: 4520, y: 2290, r: 55, h: 13 },
  { id: 'fn2', kind: 'ne', x: 4790, y: 2420, r: 50, h: 11 },
  { id: 'mb1', kind: 'koboreze', x: 9150, y: 2200, r: 30, h: 8 },
  { id: 'mb2', kind: 'koboreze', x: 9420, y: 2480, r: 36, h: 9 },
  { id: 'mb3', kind: 'koboreze', x: 9700, y: 2250, r: 28, h: 7 },
  { id: 'mb4', kind: 'koboreze', x: 9950, y: 2550, r: 40, h: 10 },
  { id: 'mb5', kind: 'koboreze', x: 10250, y: 2300, r: 32, h: 8 },
  { id: 'cx1', kind: 'koboreze', x: -2400, y: 1250, r: 26, h: 7 },
  { id: 'cx2', kind: 'ne', x: -800, y: 2600, r: 42, h: 18 },
  { id: 'cx3', kind: 'koboreze', x: 3750, y: 1500, r: 28, h: 8 },
  { id: 'cx4', kind: 'ne', x: 5900, y: 1700, r: 45, h: 20 },
```

c. `FEATURES` に名前と場所だけの4つを足す（`nanseiAsase` と同じ形）：
```js
  nishiGyosho: { name: '西の漁礁', x: -1500, y: 1750 },
  higashiSuna: { name: '東の砂場', x: 4600, y: 950 },
  higashiFukami: { name: '東の深み', x: 5600, y: 2800 },
  matsubara: { name: '松原沖', x: 9700, y: 2350 },
```

d. `areaNameAt`：`for (const b of BANKS) …` の行の**すぐ後**に4行足す（瀬の名前を優先）：
```js
  if (Math.hypot(x - FEATURES.nishiGyosho.x, y - FEATURES.nishiGyosho.y) < 450) return '西の漁礁';
  if (Math.hypot(x - FEATURES.higashiSuna.x, y - FEATURES.higashiSuna.y) < 520) return '東の砂場';
  if (Math.hypot(x - FEATURES.higashiFukami.x, y - FEATURES.higashiFukami.y) < 450) return '東の深み';
  if (Math.hypot(x - FEATURES.matsubara.x, y - FEATURES.matsubara.y) < 1100) return '松原沖';
```

e. `CHART_LABELS`：`{ name: '中央の漁礁群', … }` の行の後に、上の4つを `{ name, x, y }` で足す（3つの瀬は `BANKS` から自動で入る）。

**2. `src/core/season.js`**（どの表も**末尾に足す**。途中に入れない。`SAWARA_ZONES` は触らない）

```js
// HABITATS（アジ。far なし＝序盤7日の台本の日には出ない）
  { id: 'nishigyo_aji', area: '西の漁礁', x: -1500, y: 1750, drift: [-1440, 1810], weight: 0.8, big: 0.2 },
  { id: 'kurose_aji', hold: 'kurose', area: '黒瀬', x: -3250, y: 2450, drift: [-3200, 2510], weight: 0.8, big: 0.3 },
  { id: 'futago_aji', hold: 'futago', area: '二子瀬', x: 4650, y: 2350, drift: [4710, 2410], weight: 0.9, big: 0.3 },
  { id: 'higashisuna_aji', area: '東の砂場', x: 4700, y: 800, drift: [4780, 860], weight: 0.5, big: 0.05 },
  { id: 'eboshi_aji', hold: 'eboshi', area: '烏帽子瀬', x: 6850, y: 2150, drift: [6900, 2210], weight: 0.8, big: 0.3 },
  { id: 'matsubara_aji', area: '松原沖', x: 9700, y: 2400, drift: [9760, 2460], weight: 0.7, big: 0.2 },

// MADAI_GROUNDS（far: true ＝松じいの行き先の候補に入れない）
  { id: 'nishigyo_madai', area: '西の漁礁', x: -1500, y: 1750, spread: 350, weight: 0.7, far: true },
  { id: 'higashisuna_madai', area: '東の砂場', x: 4500, y: 1150, spread: 300, weight: 0.8, far: true },
  { id: 'matsubara_madai', area: '松原沖', x: 9600, y: 2500, spread: 450, weight: 0.85, far: true },

// ROCK_GROUNDS
  { id: 'kurose_rock', area: '黒瀬', x: -3250, y: 2450, sigmaH: 90, stock: { kasago: [8, 16], akahata: [5, 12], kijihata: [3, 8], oomonhata: [2, 6] } },
  { id: 'futago_rock', area: '二子瀬', x: 4650, y: 2350, sigmaH: 100, stock: { kasago: [6, 14], kijihata: [3, 8], oomonhata: [3, 8], ara: [0, 2], kue: [0, 1] } },
  { id: 'eboshi_rock', area: '烏帽子瀬', x: 6850, y: 2150, sigmaH: 70, stock: { kasago: [8, 18], akahata: [4, 10], kijihata: [4, 9], oomonhata: [3, 7], kue: [0, 2] } },

// REEF_BAIT の末尾に: 'kurose', 'futago', 'eboshi'

// BLUE_GROUNDS
  { id: 'kurose_b', hold: 'kurose', x: -3250, y: 2450, spread: 160, seasons: { spring: 0.8, summer: 0.5, autumn: 1, winter: 1 } },
  { id: 'futago_b', hold: 'futago', x: 4650, y: 2350, spread: 160 },
  { id: 'eboshi_b', hold: 'eboshi', x: 6850, y: 2150, spread: 150, seasons: { spring: 0.8, summer: 0.6, autumn: 1, winter: 1 } },

// ISAKI_GROUNDS（seasons は4つとも { spring: 0.8, summer: 1, autumn: 0.5, winter: 0.2 }）
  { id: 'kurose_top', hold: 'kurose', area: '黒瀬', x: -3250, y: 2450, spread: 80, weight: 0.9, seasons: … },
  { id: 'futago_top', hold: 'futago', area: '二子瀬', x: 4650, y: 2350, spread: 90, weight: 1.0, seasons: … },
  { id: 'eboshi_top', hold: 'eboshi', area: '烏帽子瀬', x: 6850, y: 2150, spread: 70, weight: 0.9, seasons: … },
  { id: 'nishigyo_isaki', area: '西の漁礁', x: -1500, y: 1750, spread: 250, weight: 0.8, seasons: … },

// AMADAI_GROUNDS
  { id: 'higashi_suna', species: 'shiroamadai', area: '東の砂場', x: 4600, y: 1000, spread: 300, n: [10, 26] },
  { id: 'higashi_fukami', species: 'akaamadai', area: '東の深み', x: 5600, y: 2780, spread: 320, n: [60, 120] },
  { id: 'matsubara_suna', species: 'shiroamadai', area: '松原沖', x: 9300, y: 2000, spread: 350, n: [10, 24] },

// SQUID_GROUNDS（線の内側に収まるよう y 2700・spread 250）
  { id: 'higashi_fukami', x: 5600, y: 2700, spread: 250 },
  { id: 'matsubara_oki', x: 10400, y: 2700, spread: 250 },
```

**3. `src/core/knowledge.js` の `GROUNDS`**（各リストの末尾に）
- `handline`：'西の漁礁', '二子瀬', '黒瀬', '烏帽子瀬', '松原沖'
- `longline`：'東の砂場', '東の深み', '西の漁礁', '松原沖'
- `negyo`：'黒瀬', '二子瀬', '烏帽子瀬', '西の漁礁', '松原沖'
- `oyogase`・`jigging`・`otoshikomi`：'二子瀬', '黒瀬', '烏帽子瀬'
- `ika`：'東の深み', '松原沖'

**4. 仲間の話**（`reports.js` は触らない）
- 小田さん・中村さん・岩崎さん・吉村さんは「線の内側の群れ」から話す場所を選んでいるので、新しい場所の話が自動で混ざる。**それでよい（意図どおり）。** 源さん・浜田さん・黒木さん・松じいの話は変わらない。
- 一本釣り・根魚の新しい場所は、仲間の話には出ない（自分で行って確かめる場所）。新しい仲間は足さない（次の計画で検討）。

**5. 画面**

a. `src/core/data.js`：小型和船の `range.label` を `'沿岸（沖は港から約3kmまで。岸沿いは東西どこへでも）'` に。

b. 港の海図（`src/ui/chart.js` `drawBriefingChart`）：
- 引数に `view`（`'home'`｜`'bay'`｜`'coast'`、既定 `'home'`）を足す。航行区域のある船（`range.maxY != null`）のときの最初の枠：
  - `home`：今のまま `{ x0: -300, x1: 3300, y0: 0, y1: maxY + 1700 }`
  - `bay`：`{ x0: -4000, x1: 7600, y0: 0, y1: maxY + 1700 }`
  - `coast`：`{ x0: -8800, x1: 10900, y0: 0, y1: maxY + 1700 }`
- 枠を候補と印で広げるとき、**その船で行けない候補（`range.maxY != null` で候補の点の y が `maxY` より大きい）は数えない**（初日に遠い候補のせいで海図が引きすぎるのを防ぐ）。印は今までどおり数える。
- 名前を書く順：先に `['黒瀬', '西の漁礁', '二子瀬', '東の砂場', '東の深み', '烏帽子瀬', '松原沖', '南西の浅瀬']`（この順）、そのあと残りを `CHART_LABELS` の順。画面の外の名前は今までどおり飛ばす（数えない）。

c. 港の画面（`src/ui/screens.js` の `brief-chart` の `actions`）：航行区域のある船のときだけ、「自分の印の一覧」の横にボタンを足す。`<button type="button" class="btn small" data-act="briefView">表示：港前</button>`。文字は今の表示（「表示：港前」「表示：湾内」「表示：岸沿い」）。その下の注記（`p.note`）の末尾に、航行区域のある船のときだけ「　岸沿いにも瀬や漁礁があります（［表示］で切り替え）」を足す。

d. `src/ui/main.js`：`app.briefView = 'home'`（保存しない）。`case 'briefView'`：`home → bay → coast → home` と切り替え、**ページ全体は描き直さず**、ボタンの文字を書き換えて海図だけ描き直す（港の海図を描く呼び出しを小さな関数にまとめ、`view: app.briefView` を渡す）。

e. 手引き（`src/ui/manual.js` の「海域と漁場」の表）に7行足す（「南西の浅瀬」の行の前に）。また同じ章の最初の段落に1文足す：「小型和船は沖へは港から約3kmまでですが、岸沿いなら東西どこへでも行けます。」
```
西の漁礁 | アジ・マダイ | イサキ・アジ | アジ・マダイ | カサゴ | 港の西3km。水深40mの砂地に漁礁が6つ。魚探で1つずつ探す
黒瀬 | アジ・ヒラマサ | イサキ・アカハタ | ブリ・ヒラマサ | ブリ・カサゴ | 西の岬の沖。40mから18mまで立ち上がる、潮通しのいい瀬
二子瀬 | アジ・ヒラマサ | イサキ・カンパチ | ブリ・アジ | ブリ・アラ | 港の東4km。60mの深みに立つ瀬で、魚探で見ると頭が2つある
東の砂場 | マダイ・シロアマダイ | シロアマダイ | マダイ・シロアマダイ | シロアマダイ | 東の浜の沖の砂地。延縄向き
東の深み | アカアマダイ | ケンサキ（夜） | アカアマダイ | アカアマダイ・ヤリイカ（夜） | 湾の東の70mの泥底。延縄と、イカの夜漁
烏帽子瀬 | アジ・ヒラマサ | イサキ・アカハタ | ブリ・ヒラマサ | ブリ・クエ | 東の岬の沖の尖った瀬。頂上20m。港から6km
松原沖 | マダイ・アジ | アジ・ケンサキ（夜） | マダイ・アジ | カサゴ | 東の岬を回った先、港から8〜9km。こぼれ瀬が点々とある。遠いぶん魚は濃い
```
（7つとも「ひとこと」の末尾に「。小型和船で行ける」を付ける。）

### 守ること
- **今ある漁場の魚は変えない。** `tests/round4.test.js` の基準（`fixtures/round4-baseline.json`）がそのまま通ること。基準を書き換えて合わせない。
- 序盤7日の台本（`SEASON_SCRIPT`）と、源さん・浜田さんの話は変わらない（`tests/info.test.js` がそのまま通る）。
- セーブの形は変えない（`SAVE_SCHEMA` 15 のまま）。
- 新しい群れ・構造物はすべて y ≤ 3000（小型和船で届く）。

### テスト
- 新規 `tests/coast.test.js`
  - (a) 3つの瀬の中心の水深：黒瀬 15〜23m、二子瀬 30〜38m、烏帽子瀬 16〜24m。中心の `areaNameAt` が名前どおり。陸でない。
  - (b) `areaNameAt`：(−1500,1750) 西の漁礁、(4600,950) 東の砂場、(5600,2800) 東の深み、(9700,2350) 松原沖。変わらない所：(2000,2250) 北の瀬、(650,1350) 西の根、(2620,1700) 東の駆け上がり、(1350,1700) 沖の平場、(−7500,3000) 南西の浅瀬。
  - (c) seed 77・101、8〜67日目：新しいアジの場所6つは、それぞれ20%以上の日に群れがいる。新しい根（`kurose_rock`・`futago_rock`・`eboshi_rock`）と新しい構造物17個のまわり80m以内に、夏（季節が summer の日）は毎日根魚がいる。新しい青物の場所3つは、それぞれ1日以上青物がいる。アマダイの場所3つは毎日いる。イカの場所2つは1日以上いる。
  - (d) 上の日々で、新しい場所の群れ（`area` が7つの名前のどれか）の中心 `a.y` はすべて 3000 以下。
  - (e) `GROUNDS` の各リストに上の名前が入っていて、7つとも `CHART_LABELS` にあり y ≤ 3000。小型和船・手巻きリールだけのプロフィールで、`buildCandidates`（今ある候補の関数）に '二子瀬' の一本釣りの聞いた話を1件入れると、その候補が `feasible.ok === true`。
- 既存のテストで落ちたときの決め：`tests/m5.test.js` の「沖の瀬のアジ ＞ 近海の平均」が新しい場所のせいで落ちたら、比べる相手を元の近海7つ（`kita_e`・`kita_s`・`kita_w`・`nishi`・`higashi_s`・`higashi_n`・`minami`）に限る（テストの意図は「沖の瀬 対 港前」）。
- `node tools/simgolden.mjs`：4本とも変わる（群れが増えるため。意図どおり）。新しい値を VALIDATION に書き、`docs/PLAN_PERF.md` の値も新しい値に直す。
- `npm run score`（成績表）：前との差を VALIDATION に書く（小型和船の1日の稼ぎが前の 0.8〜1.5倍に収まること。外れたら数字は変えずに未決事項へ）。
- e2e：港で［表示］を2回押すと文字が「表示：湾内」「表示：岸沿い」と変わり、エラーが出ない、を1件足す。seed 77 の特定の日の候補や話が変わって既存の確かめが落ちた場合：序盤7日（1〜7日目）の流れが変わったなら**止まって未決事項へ**。8日目以降の「誰がどこの話をしたか」だけの違いなら、新しい中身に合わせて確かめを直してよい（直した所を VALIDATION に書く）。
- `npm run lint`・`npm test`・`npm run build:page`・`npm run e2e`・`node tests/e2e/mobile.cjs`（港の高さの上限：iPhone 13 横・Pixel 7 は 1.1、ほかは 1.4。ボタンを足して超えたら、ボタンを「自分の印の一覧」と同じ行に収め、それでも超えるなら注記の1文をやめる）。

### 段7 実施メモ（2026-12-05）

- 計画の座標・数字・文言どおりに実装した（表は末尾に足しただけ。`round4` の基準・`info` は書き換えずに通った）。
- 計画と違う小さな直し（意図は保った）：(1) `mapping.test.js`：新しい漁礁 wg5 の中心が1ブロックの隙間に当たったので、漁礁は5m横の点も見る。(2) `negyo.test.js`・`round3.test.js`：根魚・アラ・クエの置き場所の名前の型に新しい名前を足した。(3) スマホ横の港が 1.3 画面になったので、ボタン行を1行に収める CSS を足し、注記の1文は足さなかった。(4) テスト (d) は衛星（`-cN`）を除いた群れの中心を見る（衛星は中心のまわりに散る既存の作り）。
- 測った値は VALIDATION の段7の節。成績表：小型和船の1日の稼ぎ 1.15倍。lint・テスト 367・e2e 172/172・mobile 156/156。

## 段と担当

| 段 | 中身 | モデル | 考える深さ |
| --- | --- | --- | --- |
| 1 | 海図の細かい海底をタイルで少しずつ（重さ） | Sonnet 5.5 | medium |
| 2 | 成績表 `scorecard.mjs` | Sonnet 5.5 | medium |
| 3 | 暦を季節の日数から計算する形に（コア） | Sonnet 5.5 | high |
| 4 | 始めるときに季節の日数を選ぶ（画面・セーブ版15） | Sonnet 5.5 | medium |
| 5 | 魚倉に入らない魚はリリース（コア） | Sonnet 5.5 | high |
| 6 | 落とし込みのムラ（ベイトの付き・時合） | Sonnet 5.5 | high |
| 6b | 落とし込みの数字の決め直し・延縄のリリースの知らせをまとめる | Sonnet 5.5 | medium |
| 7 | 小型和船の区域（岸沿い）に漁場を足す | Sonnet 5.5 | high |
| 次 | PLAN_R14（ブロックC：始まり・借金・寄り合い） | Opus 5.5 | high |

## 未決事項

**1.（解決・2026-12-05：`biteRateMax` 0.012・`densityHalf` 0.00002 にした。段6b で実装済み）段6の落とし込みの1日の稼ぎが、目安の上限を超えた（2026-12-05、段6の実装者）。**

測り方：`node tools/econone.mjs otoshikomi <日> 1 skiff_1`（Lv1・小型和船）。前＝段5までのコミット、後＝段6の実装（数字は計画どおり）。

| 日 | 前 | 後 |
| --- | --- | --- |
| 1 | 5,693 | 20,953 |
| 2 | 24,164 | 23,072 |
| 3 | 432 | 1,308 |
| 4 | 5,132 | 8,256 |
| 平均（1〜4日目） | **8,855** | **13,397**（1.51倍。目安は0.6〜1.3倍） |
| 5〜12日目の平均 | 5,624 | 8,878（1.58倍。5日目が 10,784→56,734 で大きい） |

一本釣りの 1〜4日目は前後とも 24,406 で、変わらない。`tools/otoprobe.mjs` の分布は目安に収まっている（ベイトの付き：30%未満 13%・90%以上 46%・中央125秒、大物の当たり：30%未満 70%・90%以上 11%）。つまり「ムラ」の形は狙いどおりだが、当たる群れ（濃い・食い気の高い）では前より多く食い、1日の合計が上がった（推測。原因の切り分けはしていない）。

決めてほしいこと（案）：
- A. このまま受け入れる。1日の稼ぎはブロックD（PLAN_R14の次）で全体を直すと決めてあるので、そこで合わせる。日ごとのばらつきが大きく（−2,280〜56,734）、4日・8日の平均は1日で動く。
- B. `biteRateMax` を 0.010 から下げる。`otoprobe` では 0.008 で「30%未満 72%・90%以上 9%・密度1e-4で食い気1：138秒に1回」、0.007 で「74%・8%・157秒」（0.007 は90%以上が目安の9〜13%を外れる）。稼ぎがどれだけ下がるかは未測定。
- C. 測る日数を増やして（例：1〜30日目、2〜3レベル）から決める。

段6の実装はコミット済み（数字は計画どおり）。どの案でも、数字の変更は `src/core/data.js` の `METHODS.otoshikomi` の1〜2か所と、`docs/VALIDATION.md` の段6の節の数字の直しだけ。
