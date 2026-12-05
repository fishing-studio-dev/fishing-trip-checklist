# 重さ対策の計画（Opus が作成・Sonnet が実行）— 2026-11-30

ユーザーの報告：「少しマシになったが、まだまだ重い」（Pixel 8・中型漁船・サイドビュー魚探 SV-1・ソナー CS-1・竿4本・甲板員）。
C247 でシミュレーションを約12倍軽くした（1ステップ 3.52ms → 0.28ms）あとに、Opus が測り直した結果と、残りの直し方。

## 1. 測り方（この計画のすべての段で使う）

道具は `game/tools/` に置いた（Opus が作成・コミット済み）。

| 道具 | 何を測るか | 使い方 |
| --- | --- | --- |
| `tools/simbench.mjs` | シミュレーション1ステップ（0.1ゲーム秒）の時間。いちばん重い装備（SV-1・ソナー・電動リール4本・甲板員）で七つ曽根を操業 | `node tools/simbench.mjs`（引数：日・漁法・x・y） |
| `tools/simgolden.mjs` | 決まった4つの航海を900ゲーム秒進めたあとの指紋（`simHash`・ソナーの絵・サイドビューの絵）。**速くする直しで変わってはいけない** | `node tools/simgolden.mjs` |
| `tools/perfbreakdown.cjs` | 画面つきの1フレームの内訳。Pixel 7 横持ち・CPU 4倍遅い（スマホ相当）・同じ装備で10秒間のCPUプロファイル。忙しかった時間（ms/10秒）と、大きな仕事ごとの時間 | `node tools/perfbreakdown.cjs op1`（操業×1）／`op4`（操業×4）／`sail`（航行） |

注意：ヘッドレスの Chromium には GPU がない。GPU の時間はこの数字に入らない。解像度は自動で下がる。数字は「CPU の仕事がどれだけ減ったか」の比較に使う。

### 基準の値（この計画を書いた時点、コミット `f1bc2b9`）

`node tools/simgolden.mjs` の出力（段1〜段3のあとも、この4行が**完全に同じ**であること）：

```
handline   day 38 op true  sim 0d7a8f9f  sonar 598740090  side 285405995  hold 0
negyo      day 20 op true  sim f3db2a15  sonar 425515541  side 80192932  hold 4
otoshikomi day 41 op true  sim 973132c6  sonar 596596689  side 850276326  hold 0
oyogase    day 12 op false  sim c3e0a972  sonar 162889162  side 679223915  hold 0
```

`node tools/simbench.mjs`：0.23〜0.28 ms/ステップ（同じ機械で揺れる。3回測って中央値を使う）。

`node tools/perfbreakdown.cjs`（ms/10秒、CPU 4倍遅い）：

| 仕事 | 操業×1 | 操業×4 | 航行 |
| --- | ---: | ---: | ---: |
| 忙しかった時間（全体） | 4481 | 5766 | 3472 |
| シミュレーション（`advanceVoyage`） | 1752 | 3242 | 724 |
| 　うち 魚探の1ピン（`pingColumn`） | 491 | 998 | 242 |
| 　うち 釣り（`stepOperation`） | 423 | 864 | — |
| 　うち ソナー（`stepSonar`） | 349 | 673 | 400 |
| 3D（`render`） | 827 | 619 | 921 |
| 上の表示・操作パネル（`updateHud`） | 570 | 635 | 346 |
| 海図（`drawChart`） | 440 | 441 | 544 |
| ソナーの絵（`drawSonar`） | 314 | 349 | 315 |
| 配置（`layoutHudNow`） | 124 | 135 | 105 |
| 自分の水深図（`bathyCanvas`） | 99 | 122 | 156 |

## 2. 原因（Opus の分析）

1. **シミュレーションの群れの探し方**（全体の約4割、×4では約6割）
   - 1ステップの中で、群れの位置を求める `posesAt` が何度も呼ばれる（魚探・サイドビュー・ソナー・釣りの針）。
   - そのたびに 377群すべてに `reachOf`（7項目の照合と WeakMap の参照）を行う。`reachOf` だけで 311ms/10秒。
   - `densityAt`・`echoDensityAt` も、遠い群れを除くまでに 377群を回る（`SPECIES` の参照・`schoolTotal` を含む）。
2. **ソナーの絵**（`drawSonar`、約7%）
   - 描くたびに 160×160画素すべてで `Math.hypot` と `Math.atan2` を計算している。画素とデータの対応は、いつも同じ。
3. **自分の水深図**（`bathyCanvas`）
   - SV-1 は1ピンごとに水深を記録する。記録の数で判定しているので、1秒ごとに水深図の全体（色の層と等深線）を作り直している。
4. **上の表示・操作パネル**（約1割）
   - チップを `innerHTML` で丸ごと書き換えている。書き換えのあと配置を読む（`getBoundingClientRect`）ので、その場で画面を組み直させている。
   - `layoutHudNow` は、変化がなくても0.5秒ごとに全パネルの位置を一度消して置き直す。
5. **2Dの計器の解像度**
   - 海図・魚探・サイドビュー・ソナーのキャンバスを、端末の解像度（最大2倍）で描いている。スマホでは画素数が4倍になり、絵を GPU へ送る量も増える。
6. **3D**（約2〜3割）
   - CPU側は three.js の行列計算と描画命令。航行中は全体の27%。画質「自動」でも毎フレーム描いている。

## 3. 段ごとの作業

全段に共通の決まり：

- 1段＝1コミット。末尾に Co-Authored-By と Claude-Session の2行を付ける。`git push -u origin ccr-54e180b6-f3sg4p`（`-q` は付けない）。
- 段の終わりに、`npm run lint`・`npm test`・`node tools/simgolden.mjs`（基準と同じ）を通す。画面を触った段は、`npm run build:page` → `npm run e2e -- --trace off` と `node tests/e2e/mobile.cjs --trace off` も通す。
- `docs/DECISIONS.md`（C249〜）・`docs/STATUS.md`・`docs/VALIDATION.md` に1行ずつ書く。この計画の末尾の「段Nで実際にやったこと」にも書く。
- `simgolden` の値が1つでも変わったら、その直しはやめて元に戻す。同じ失敗が2回続いたら、止めて末尾の「未決事項」に書く。

### 段1：群れの空間索引（Sonnet 5.5・high）

ねらい：`posesAt`・`densityAt`・`echoDensityAt` で、377群を毎回回らないようにする。

ファイル：`game/src/core/world.js`。

1. 索引 `schoolIndex(world)` を作る。`WeakMap` で world ごとに持ち、`idx.n !== world.schools.length` のときに作り直す。中身は次のとおり。
   - `rcs[i]`：各群れの `reachOf(s)`。
   - `stubs`：各群れの `reachOf(s).stub` を並べた配列（長さ n）。
   - `grid`：1000m の格子（`Map`、キーは `ix * 100000 + iy`、値は群れの番号の配列）。群れ i は、中心 `(rc.mx, rc.my)`・半径 `rc.R + 6 * s.sigmaH + 60` の円の外接正方形が重なる格子すべてに入れる。
   - `dynamic`：`s.light`（集魚灯の下に集まったイカ。毎ステップ `a`・`b` が書き換わる）の群れの番号。格子には入れない。
2. `posesAt(world, t, near)`（`near` があるとき）を次のように書き換える。
   - `out = idx.stubs.slice()`。
   - `near.x ± near.r`・`near.y ± near.r` の正方形に重なる格子の群れと、`dynamic` の群れについてだけ、今と同じ判定をする：`reachOf(s)` を取り直し、`lim = near.r + 6 * s.sigmaH + 60 + rc.R` の円で判定。内なら `out[i] = cachedPose(world, s, t, i)`。
   - 同じ群れを2度調べないよう、`idx.mark`（`Int32Array`）に呼び出しの通し番号を書いて重複を除く。
   - `dynamic` の群れは `reachOf(s).stub` を使う（`idx.stubs` の値は古い位置のことがある）。
3. `densityAt`・`echoDensityAt` の判定の順番：`poses` が渡されたときは、`poses[i].stub` をループの**最初**に調べて飛ばす（今は `SPECIES` の参照より後にある）。
4. 試験（`game/tests/perf.test.js` に足す）：
   - **新旧一致**：今の `posesAt` を試験の中に `posesAtOld` としてそのまま写す。3日（20・38・52）×20か所（`hashFloat` で海域内の点を決める）×半径（40, 120, 300, 640, 1000）×時刻3つ（6時・10時・15時）で、新旧の各要素が次の条件を満たすこと：stub かどうかが同じ、stub でないものは `deepEqual`。
   - イカの集魚灯の群れ（`light`）がある world でも一致すること：`createVoyage` で `ika` を操業し、日没後まで進めたもので比べる。
   - `node tools/simgolden.mjs` が基準と同じであること（試験ではなく手で確かめ、VALIDATION に書く）。
5. 目標：`node tools/simbench.mjs` が 0.15ms/ステップ以下。`perfbreakdown op4` のシミュレーションが 3242 → 2000ms 以下。

### 段2：絵の描き直しを減らす（Sonnet 5.5・medium）

ファイル：`game/src/ui/sonarView.js`・`game/src/ui/main.js`・`game/src/ui/chart.js`・`game/src/ui/sounderView.js`・`game/src/ui/sideView.js`、新しく `game/src/ui/canvasDpr.js`。

1. ソナーの絵（`sonarView.js`）：
   - 画素→データの番号の表 `PIXEL_INDEX`（`Int32Array(N*N)`、円の外は −1）を、モジュールを読み込んだときに1回だけ作る。式は今の `hypot`・`atan2` と同じ。
   - 描くときは、`v = sonar.data[PIXEL_INDEX[p]]` を `Uint32Array` の色表（`sounderView.js` の `LUT32` と同じ作り方）で書く。円の外は 0（透明）。
   - 試験：`PIXEL_INDEX` を export し、全画素について、今の式で求めた番号と一致すること（`tests/perf.test.js`、node で計算できる）。
2. 自分の水深図（`main.js` の `bathyAt` の判定）：作り直しは 1秒ごと → **4秒ごと**。
3. 海図（`main.js` の `chartAt` の判定）：小さい海図は 100ms → **200ms**、拡大した海図は 50ms のまま。
4. 2Dの計器の解像度：`canvasDpr.js` に `canvasDpr()` を作り、`Math.min(window.devicePixelRatio || 1, cap)` を返す。
   - `cap` は画質「自動」で 1.5、「軽い」「いちばん軽い」で 1。`main.js` の `applyPerf()` から `setCanvasDprCap(n)` で設定する。
   - 置き換える所：`chart.js` の2か所（668・887行あたり）、`sounderView.js`・`sideView.js`・`sonarView.js` の `Math.min(window.devicePixelRatio || 1, 2)`。
   - 3D（`scene3d.js`）は今の仕組みのまま。
5. 確かめること：
   - 通し試遊（PC・スマホ）が全部通ること。
   - `perfbreakdown`（3つの状況すべて）で、`drawSonar` が 315 → 60ms 以下、`bathyCanvas` が 156 → 50ms 以下、`drawChart` が 544 → 330ms 以下。

### 段3：上の表示と配置（Sonnet 5.5・medium）

ファイル：`game/src/ui/main.js`（`updateHud`・`layoutHud`・`updateHudStatic`）。

1. 上のチップ（`#hudTop`）を `innerHTML` で作るのをやめ、チップごとの要素を持ち続ける。
   - 関数 `renderChips(el, list)` を作る。`list` は `[{ id, k, v, cls, act? }]`。
   - 要素は `id` で持つ。`k`・`v` は文字が変わったときだけ書く（`v` は船首の矢印の SVG を含むので `innerHTML`）。`cls` が変わったときだけ className を変える。順番が変わったときだけ並べ直す。
   - `tideGraph`・`chart` のボタン型チップ（`act` あり）は `<button>` で作る。
   - 書き出す文字と見た目は今と同じ（e2e のチップの文字の確認がそのまま通ること）。
   - 書き込みは毎秒2回までのまま（`hudTopAt` 500ms）。
2. `layoutHudNow`：0.5秒ごとの定期実行をやめる。代わりに次のどれかで「組み直しが必要」の印を立て、次のフレームで1回だけ組み直す。
   - 今の `sig` が変わったとき。
   - `ResizeObserver`（`#hudTop`・`#opPanel`・`#msgs`・`#tanaBox`・`#guide` の大きさが変わったとき）。
   - `window` の `resize`。
3. 確かめること：
   - 通し試遊（PC・スマホ）が全部通ること。特に、スマホの「パネルが点滅しない」（4端末）、横持ちの計器の並び、操作パネルがボタンに重ならないこと。
   - `perfbreakdown op1` で `updateHud` が 570 → 300ms 以下、`layoutHudNow` が 124 → 40ms 以下。

### 段4：3Dの描画を間引く（Sonnet 5.5・medium）

ファイル：`game/src/ui/main.js`（`skip3d` の判定）、`game/src/ui/screens.js`（`perfCard` の説明文）。

1. 画質ごとの3Dの描画：
   - 「軽い」「いちばん軽い」では、3Dは2フレームに1回だけ描く（`skip3d` に `app.perf.quality !== 'auto' && (frameNo & 1)` を足す。`frameNo` は実行したフレームの通し番号）。
   - 「自動」では、30fps 固定（`minFrameMs > 20`）に落ちたときも同じく2回に1回。
   - 新しい魚が揚がった（`newLandings.length`）フレームは必ず描く。
2. `perfCard` の説明文に1文足す：「軽い・いちばん軽いでは、海の絵の動きを半分にして軽くします」。
3. 確かめること：
   - 通し試遊（PC・スマホ）が全部通ること。
   - 「いちばん軽い」で `perfbreakdown`（`addInitScript` の `quality` を `lowest` にした版を手で1回）の `render` が半分前後になること。

### 段5：測定・記録・公開（Sonnet 5.5・medium）

1. `node tools/perfbreakdown.cjs op1`・`op4`・`sail` を測り、上の基準の表と並べて `docs/VALIDATION.md` に書く（忙しかった時間と、各仕事の時間）。
2. `node tools/simbench.mjs`（3回の中央値）と `node tools/simgolden.mjs` の結果も書く。golden は基準と同じであること。
3. DECISIONS・STATUS を更新する。
4. 公開：`npm run build:page` → `dist/ryoshi-game.html` を scratchpad の `publish/ryoshi-game.html` へコピー → `https://claude.ai/artifact/Lc8UNWGpvdxYXdQuThEnwJ` へ公開する。
5. 返事で、ユーザーに実機の性能表示の数字（同じ場所・装備・速度）を頼む。

目標（段1〜4を合わせて、CPU 4倍遅い）：

| 状況 | 忙しかった時間（基準 → 目標） |
| --- | --- |
| 操業×1 | 4481 → 2800ms 以下 |
| 操業×4 | 5766 → 3800ms 以下 |
| 航行 | 3472 → 2400ms 以下 |

届かなかった項目は「未決事項」に数字を書く（直しは足さない）。

## 4. 段ごとの担当

| 段 | 中身 | モデル | 思考量 |
| --- | --- | --- | --- |
| 1 | 群れの空間索引（シミュレーション） | Sonnet 5.5 | high |
| 2 | ソナーの絵・水深図・海図の描き直し・計器の解像度 | Sonnet 5.5 | medium |
| 3 | 上の表示を差分で書く・配置は変化したときだけ | Sonnet 5.5 | medium |
| 4 | 3Dの描画を間引く（軽い画質・30fps固定時） | Sonnet 5.5 | medium |
| 5 | 測定・記録・公開 | Sonnet 5.5 | medium |

## 追記：指紋の基準が変わった（2026-11-30、沖の群れの追加のあと）

世界に群れが増えた（C255）ので、`simgolden` の `sim` の値だけが変わった。新しい基準：`handline 2fb425c1`・`negyo 1f846ed4`・`otoshikomi 79473d53`・`oyogase 311148f0`（`sonar`・`side` は前と同じ）。

## 追記2：指紋の基準が変わった（2026-12-01、沖の群れをさらに増やしたあと：C256）

新しい基準：`handline c12e095d`・`negyo eb7d064c`・`otoshikomi d448d04a`・`oyogase ceba21be`（`sonar`・`side` は前と同じ）。

## 追記3：指紋の基準が変わった（2026-12-01、散り魚と子群れのあと：C259・C260）

新しい基準：`handline f748909e`・`negyo c43d39fb`・`otoshikomi 8d1e145d`・`oyogase 8f88798e`、`sonar`：handline 598740090（変わらず）・negyo 359455160・otoshikomi 596596689（変わらず）・oyogase 345562612、`side`：handline 285405995・negyo 80192932・otoshikomi 850276326・oyogase 753172208（oyogase だけ変わった）。

## 追記4：指紋の基準が変わった（2026-12-01、反応の形と沖の気分のあと：C261）

新しい基準：`handline f748909e`（変わらず）・`negyo f6ef24c8`・`otoshikomi 8d1e145d`（変わらず）・`oyogase 8f88798e`（変わらず）、`sonar`：negyo 425515541・oyogase 489023740、`side`：negyo 960190117・oyogase 427292595（handline・otoshikomi は変わらず）。

## 追記5：指紋の基準が変わった（2026-12-01、合わせたあと：C262）

新しい基準：`handline d30e87b5`・`negyo 887e2cf2`・`otoshikomi f952ab49`・`oyogase 7abe5681`、`sonar`：handline 300446369・negyo 469101358・otoshikomi 764595904・oyogase 708989150、`side`：handline 245487421・negyo 959711973・otoshikomi 850276326・oyogase 285312088。

## 追記6：指紋の基準が変わった（2026-12-01、ソナーを画面の時計で回し、群れの深さの記憶を格子にしたあと：C265）

新しい基準：`handline dca979ca`・`negyo a7c7415b`・`otoshikomi 64db8ad5`・`oyogase 41efae38`、`sonar`：handline 300446369・negyo 570334449・otoshikomi 57378656・oyogase 115811353、`side`：handline 245487421・negyo 178608666・otoshikomi 850276326・oyogase 712412701。

## 段1で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次のとおり。
  - 格子の幅の余白（`GRID_PAD`）は 0。群れの円（半径 R+6σ+60）と問い合わせの円（半径 r）が重なる条件は、2つの正方形が重なる条件より厳しいので、余白は要らない。
  - 重複の印（`mark`）は `Float64Array`（`Int32Array` だと通し番号があふれる）。
  - 試験の `posesAtBrute` で、集魚灯のイカが同じステップの中で動くと、使い回した古い姿勢が返ることが分かった。使い回しの札に、群れの動く範囲（`reachOf` の結果）を持たせ、変わったら捨てるようにした。
  - 「近く」の問い合わせは、`densityAt`・`echoDensityAt` のループでは、stub の判定を最初にした。

## 段2〜4で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは次のとおり。
  - ソナーの絵の再描画は 150ms → 200ms ごと（目標の `drawSonar` ≦60ms に近づけるため）。実測は 76ms（航行は 71〜102ms）で、目標にわずかに届かない。
  - `bathyCanvas` は 62ms（目標 ≦50ms）。作り直しの間隔を 4秒にしたが、1回あたりの作り方は変えていない。
  - 段3：チップは `renderChips`（要素を持ち続ける）。配置は `ResizeObserver`＋入力の署名が変わったときだけ（250ms 以上あけて）。`ResizeObserver` がない環境では 0.5秒ごとに戻す。
  - 通し試遊の3か所（「揚げ縄機で巻き上げています」「活きアジ残り」「#hudTop に沖の瀬」）は、間引いた書き換えを待つ形に直した。
  - 段4：`perfbreakdown` に `PERF_QUALITY=auto|light|lowest` を足した。

## 段5で実際にやったこと（Sonnet・記録）

- 測定・記録・公開は `docs/VALIDATION.md` の「重さ対策（PLAN_PERF 段1〜5）の結果」。公開ページを更新した。

## 未決事項

1. **目標に届かなかった項目**（値は VALIDATION）：操業×1 の忙しい時間 3165ms（目標 2800 以下）、操業×4 の忙しい時間 5917ms（目標 3800 以下。持ち時間いっぱいで頭打ち。10秒に600ゲーム秒のうち575を計算）。
   - 残りの大物は、魚探の1ピン（`pingColumn`）とソナー（`stepSonar`）。どちらも「1ピン／1方向ごとに水深を何度も引く・群れの密度を全部足す」計算で、さらに軽くするには、水深の格子の使い回し（ピン間で船が数m動くだけ）や、群れの密度の前計算を設計する必要がある。
   - 決めてほしいこと：実機（Pixel 8）の性能表示の数字を見てから、(a) このまま、(b) 魚探・ソナーをさらに軽くする計画（Opus）、(c) 3Dをさらに間引く、のどれにするか。

## 追記（2026-12-02、PLAN_R9 段1）

ソナーの1周が15秒→12秒、落とし込みの棚の読み直し（20秒おき）で、`simgolden` の値が変わった。新しい基準（段1の終わり）：`handline sim dca979ca sonar 300446369 side 245487421`・`negyo sim a7c7415b sonar 471615410 side 178608666`・`otoshikomi sim 504b39cd sonar 764595904 side 850276326`・`oyogase sim 41efae38 sonar 912993486 side 712412701`。変わったもの：`sonar`（12秒）と、`otoshikomi` の `sim`（棚の読み直し）だけ。

## 追記（2026-12-02、PLAN_R9 段9）

- `simgolden` は段1の基準のまま（段2〜8は画面と測り役のみ。段4の手助けは core に足したが、乱数・魚・シミュレーションの状態を使わないので値は変わらない）：`handline dca979ca／negyo a7c7415b／otoshikomi 504b39cd／oyogase 41efae38`。
- 海図の重さ（`tools/perfbreakdown.cjs`、Pixel 7 横・CPU 4倍遅い・`&chartdev=0`・10秒あたりの `drawChart`）：拡大・航行 550→78ms、拡大・操業 496→66ms、小さい・航行 119〜142→85ms。

## 追記（2026-12-03、PLAN_R10 段6）

沖の魚を大きくした（`OFFSHORE.sizeShift` 0.95）ので、`simgolden` の値が変わった。新しい基準：`handline sim cc7c2c15 sonar 300446369 side 245487421`・`negyo sim 33c38184 sonar 776639685 side 186515913`・`otoshikomi sim 9bfa65a6 sonar 290044941 side 850276326`・`oyogase sim df3ab098 sonar 912993486 side 712412701`。

## 追記（2026-12-05、PLAN_R13 段7）

小型和船の区域に漁場を7つ足したので（群れが増えた）、`simgolden` の `sim` が4本とも変わった（`sonar`・`side` は前と同じ）。新しい基準：`handline sim a57e7e08 sonar 300446369 side 245487421`・`negyo sim 1252ee62 sonar 776639685 side 186515913`・`otoshikomi sim 660e2326 sonar 290044941 side 850276326`・`oyogase sim 3b8bb95b sonar 912993486 side 712412701`。
