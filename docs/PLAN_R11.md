# PLAN_R11：スマホの仕上げ（操作盤を低く・窓の外枠・配置変更・港を1画面に）

作成：2026-12-03（Opus）。実装：Sonnet 5.5。段は上から順に。ユーザー「すべて進めて」（PLAN_R9 5c の残り3つ）。

## 今の測り（2026-12-03）

- 縦持ちの操作盤（舵・レバー・操作ボタン・システムボタン）が画面の高さの約33%（iPhone 13 で 436〜656px の 220px）を取っている。このため操業の窓は、案内が出ているとき iPhone 13 で 124px、SE で 83px しかない。
- 港の各ページ（画面いくつ分）：今日の漁 iPhone 13 縦 2.7・横 3.0・SE 3.4・Pixel 7 縦 2.2、仲間 2.2〜4.3、海と季節 1.3〜2.1、船 1.8〜2.7、設定 1.4〜2.8、市場・記録 1〜1.4。

## 決めたこと（Opus）

1. **縦持ちの操作盤を1段に**（UX §2.1）。縦長のレバーをやめ、［◀舵］［▼］［今の段「半速」］［▲］［舵▶］の1行（高さ 52px）にする。▲▼はレバーの1段ずつ（`throttleUp`／`throttleDown`、W/S と同じ）。真ん中の段の名前を押すと、レバーの段の一覧が上に開き、押した段にする（今のレバーの目盛りと同じ `throttleSet`）。操作ボタンの行（操業開始・流し直し・漁法・印・帰港・その他）はそのまま。横持ちと PC は今のまま。これで縦持ちの操作盤は約220px → 約116px になる見込み。
2. **窓の外枠**：スマホ（`pointer:coarse`）の見出しの高さは 32px（PC 30px は今のまま）。見出しの字 12px、見出しのボタンは見た目そのまま・押せる所は `::before` で 40px（R9 5b で入れた）。見出しの字が切れるときは機種名を省く（「サイドビュー魚探 SV-1」→「魚探」、「海図（GPSプロッター）」→「海図」。幅 220px 以上のときだけ長い名前）。
3. **スマホの配置変更は「区画の入れ替え」と「仕切り」だけ**（UX §5.2。指で窓を自由に動かすと、海図のタップや長押しと取り違えるため）。対象は JS が置いている2つの並べ方：縦持ちの操業中（`layoutPortraitFish`：上・中・下左・下右の4区画）と、横持ちの計器を並べた表示（`layoutInstruments`：左から海図・魚探・ソナー・操業の列）。
4. **港を1画面に**：スマホでは「今日の漁」を2列（左に小さい海図 最大 200px、右に候補の1行ずつ）にし、候補の根拠は**全部閉じて**始める（押すと開く、開くのは1件だけ）。甲板員・イカ釣りの選択は「出港の設定」の折りたたみに入れる。仲間のページは欄の中でスクロール（ページはスクロールしない）。海と季節・船・設定は、カードの中身を折りたたみ（見出しだけ見せる）にする。

5. **（2026-12-03 追加・ユーザー）舞台（3Dの海）は配置の場所を取らない**。ユーザー「舞台の部分はあってもなくても OK なんで、確実にこの場所を取らないようにしてください…背面はこのままの状態で、舞台を置くんだったら任意でタブを出して、好きな場所に配置する」。PC の並べ方の表から `stage` を消す（窓は真ん中にも自由に置け、重なりの警告・並べ直しの対象にもならない）。3D は今までどおり画面全体の一番背面。任意の窓「海の様子」（`sea`）を足す：配置の編集で［海の様子の窓を出す］を押すと出て、ほかの窓と同じに動かせる・大きさを変えられる・保存される。窓の中身は透明（枠と見出しだけ）で、背面の 3D のカメラの中心をその窓の真ん中にずらす（`camera.setViewOffset`。3D を2回描かない）。窓がないときのカメラは今のまま。
6. **（2026-12-03 追加・ユーザー）操業の窓には、どんなに狭くても仕掛けごとの行を残す**。ユーザー「以前のように各仕掛けごとにどういう状況かがわかるように入れてください」。折りたたみ（R9 段6）で `.op-rig` を隠すのをやめる。狭いときは手順の列（`ol.steps`）だけを隠し、代わりに今の手順の名前（例「巻き上げ」）を1語で出して、1行（仕掛けの名前・今の手順・様子）にする。

## 段0：舞台を配置から外す・「海の様子」の窓・仕掛けごとの行 — Sonnet 5.5・high

1. `src/ui/layout.js`
   - `DEFAULT_LAYOUTS.pc` から `stage` を消し、真ん中の空きを少し狭める（数字は％、[x, y, w, h]）：
     - `search: { chart:[0,0,32,56], sonar:[0,56,32,44], msgs:[32,80,32,20], sounder:[64,0,36,60], op:[64,60,36,40] }`
     - `fish: { chart:[0,0,28,50], sonar:[0,50,28,50], msgs:[28,82,34,18], sounder:[62,0,38,52], op:[62,52,38,48] }`
     - `chartBig`：今のまま（`stage` はもともとない）。
     - `watch: { msgs:[0,92,76,8], sounder:[76,0,24,70], op:[76,70,24,30] }`（左の大きな空きはそのまま背面の 3D が見える）。
   - 先頭のコメントの「`stage` is the place of the 3D sea」を消し、「the 3D sea is always behind everything; the optional `sea` window only frames it」に。
   - `export const OPTIONAL_PANELS = { sea: [32, 0, 32, 60] };`（出したときの最初の場所）。`loadLayout`：保存に `sea` があれば（4つの有限の数・幅と高さ > 2）、既定になくても `base.sea` に入れる。保存に `stage` があっても今までどおり捨てる（既定にないので）。
   - `MIN_SIZE` に `sea: [200, 140]`。
2. `index.html`：`#hud` の中（`#msgs` の前）に
   `<section id="seaPanel" class="panel sea-panel" hidden><div class="panel-head"><span>海の様子</span></div><div class="sea-body"></div></section>`
3. `styles.css`：`.sea-panel { background: transparent; border: 2px solid rgba(255,255,255,.35); box-shadow: none; pointer-events: none; }`、`.sea-panel .panel-head { background: rgba(10,20,30,.55); pointer-events: auto; }`、`.sea-body { flex: 1; }`。`#hud.editing .sea-panel { pointer-events: auto; }`。（ほかの窓の `.panel` の背景の決まりに負けないよう、セレクタは `#hud .sea-panel` にする。）
4. `src/ui/main.js`
   - `layoutWorkspacePC`：`present` を `[]` から始める（`'stage'` を消す）。`lay0.sea`（編集中は `layoutEdit.panels.sea`）があれば `present.push('sea')`。置く窓の表（2か所の `[['chart','chartPanel'], …]`）に `['sea','seaPanel']` を足す。`$('seaPanel').hidden = !boxes.sea`。
   - 3D のカメラ：`boxes.sea` があるとき、その窓の真ん中（`#app` の中の px：`cx = wsX + b.left + b.width/2`、`cy = y0 + b.top + b.height/2`）を `app.seaCenter = {x, y}` に、ないとき `app.seaCenter = null`。`scene3d.js` に `setCenter(c)` を足して export：`c` があれば `camera.setViewOffset(W, H, W/2 - c.x, H/2 - c.y, W, H)`（W・H は `resize` と同じ canvas の大きさ）、`null` なら `camera.clearViewOffset()`。`resize()` の中でも今の中心で掛け直す。`layoutWorkspacePC` の終わりで `scene && scene.setCenter(app.seaCenter)`。PC 以外（スマホの並べ方）では `scene.setCenter(null)`。
   - 3D を止める条件：`atSea && app.chartBig` を `atSea && app.chartBig && !app.seaCenter` にする（海図を大きくしていても「海の様子」の窓があれば描く）。
   - 案内（`#guide`）の位置：`boxes.stage` を使っている所を、作業場の上端から 4px（`gd.style.top = y0 + 4 + "px"`）に。
   - 編集：`EDIT_PANELS` に `sea: 'seaPanel'`。編集の帯のボタンに `<button type="button" class="btn small" data-act="layoutSea">海の様子の窓を出す</button>`（あれば文字は「海の様子の窓をしまう」）。`layoutSea`：`layoutEdit.panels.sea` があれば消す、なければ `OPTIONAL_PANELS.sea.slice()` を入れる。ボタンの文字を直し、`layoutDirty = true; layoutHud();`。`layoutReset` は既定（`sea` なし）に戻る（今のまま）。保存は今の `saveLayout` がそのまま `sea` を書く。
   - 重なり：`overlapsOf`・`packLayout` は今のまま（`sea` もほかの窓と同じ扱い。`stage` がないので真ん中に置いても警告は出ない）。
5. 操業の窓の仕掛けごとの行（`stepRow`）：`ol.steps` の後ろに `<b class="rig-now">${steps[at] ? steps[at][1] : ''}</b>` を足す。
   - `styles.css`：`.rig-now { display: none; font-size: 12px; color: var(--accent); }`。f4 の決まりから `.hud-op.f4 .op-rig` を消す（`#tanaBox` だけ残す）。f2 に `.hud-op.f2 .rig-now { display: inline; }` と `.hud-op.f2 .op-rig { grid-template-columns: auto auto 1fr; margin: 2px 0; }`、`.hud-op.f2 .rig-detail { grid-column: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }` を足す（1行：仕掛けの名前・今の手順・様子）。
   - `foldOpPanel` の説明のコメントを「the rows of each rig never fold away (they go to one line)」に直す。
6. 確認
   - `tests/layout.test.js` の今のテストを新しい既定に合わせて直す：`fillLayout` の present から `'stage'` を消す。`f.chart` は `[0, 0, 32, 100]`、`g.sounder` は `[64, 0, 36, 100]`、`g.stage` の行は消す（`h` は今のまま）。`boxesOf` のテストの present からも `'stage'` を消す。
   - `tests/layout.test.js` に足す：既定のどの並べ方にも `stage` がない。保存に `stage` があっても読んだ結果にない。保存に `sea` があれば読んだ結果にある。`sea` と `op` が重なると `overlapsOf` が拾う。
   - e2e（`e2e/playthrough.cjs` の PC の配置の確認の所）：編集を始めて、窓を真ん中（x 40％）に動かして保存しても「重なっている窓があります」が出ない。［海の様子の窓を出す］→ `#seaPanel` が見える → 保存 → 編集の外でも見える・`window.__ryoshi` から `app.seaCenter` が窓の真ん中（±2px）。［既定に戻す］→ 保存で消える。
   - e2e（操業中、手釣りで仕掛けが2本の船）：`#opPanel` に f1〜f7 を順に付けて、どれでも `.op-rig` の数が仕掛けの数と同じで全部見える（`offsetParent !== null`）。f2 以上で `.rig-now` が見え、文字が空でない。
   - lint・test・e2e・mobile（スマホでは `#seaPanel` が出ないこと）。simgolden は変わらないこと（UI だけの変更）。

## 段1：縦持ちの操作盤を1段に・窓の外枠 — Sonnet 5.5・high

1. `index.html`：`#helmGroup` に、縦持ち用の［▼］［段名］［▲］を足す（`<button class="ctl port-only" data-act="throttleDown">▼</button>` など。段名のボタンは `id="throttleName" data-act="throttleMenu"`）。
2. CSS：`#hud.phone-port .helm-mid { display:none }`（レバーを隠す）、`.port-only { display:none }`、`#hud.phone-port .port-only { display:inline-flex }`、`#hud.phone-port .rudder-btn { min-height: 48px; flex-direction: row }`、操作盤の行の高さ 52px。
3. `main.js`：`throttleName` の文字をレバーの今の段の名前に（`updateHelmGauges` で）。`throttleMenu` で、レバーの段の一覧（全速〜後進）を小さな窓で出し、押した段に `throttleSet`、外を押すと閉じる。
4. 見出し：`@media (pointer: coarse) { .panel-head { min-height: 32px; font-size: 12px } }`。海図・魚探の見出しの文字は、見出しの幅が 220px 未満なら短い名前（`chartTitle`・`sounderTitle` を書くところで幅を見る。幅は `layoutHud` のときに測って `app.narrowHeads` に覚える）。
5. 確認（`mobile.cjs`）：縦持ちで操作盤（`#controls`）の高さが 130px 以下。▲▼で段が変わる（`voyage.boat.throttle`）。段名を押して一覧から「半速」を選ぶと半速になる。縦持ちの操業中の窓の高さ：iPhone 13 ≧ 180px・SE ≧ 120px（案内が出ていても）。今ある縦持ちの確認（舵の押し続け・レバーのタップ）は、新しいボタンに合わせて直す（レバーの確認は横持ちだけで行う）。

## 段1b：縦持ちの操作盤を2行に（未決事項1の答え：案A） — Sonnet 5.5・high

Opus の決定（2026-12-03）：**案A**。ユーザーの返信「a」を案Aの選択とみなした。縦持ちの操作盤は「舵の行」と「操作ボタン＋［その他］の行」の2行にする。［早送り］［停止］は［その他］の一覧に入れる（早さは状況帯の「時間 ×N」で見える。停止は1手増えるが、操業は自動なので急いで止める場面は少ない）。横持ち・PC は今のまま。

1. `styles.css`（縦持ちだけ。セレクタは `#hud.phone-port`）
   - `#hud.phone-port #helmGroup { flex: 1 0 100%; justify-content: center; }`（舵の行は1行を占める）
   - `#hud.phone-port #sysGroup { display: none; }`（今の `> :not(#btnSpeed):not(#btnPause) { display:none }` と `#sysGroup { flex-wrap: nowrap }` の2行を消して、これに置き換える）
   - `#hud.phone-port .hud-controls { flex-wrap: wrap; }`、`#hud.phone-port .cmds { flex: 1 1 auto; flex-wrap: nowrap; min-width: 0; }`、`#hud.phone-port .cmds .ctl, #hud.phone-port #btnMore { font-size: 13px; padding: 4px 6px; min-width: 0; }`、`#hud.phone-port #btnMethod { max-width: 76px; overflow: hidden; text-overflow: ellipsis; }`、`#hud.phone-port #btnMore { flex: none; min-height: 40px; }`
   - その他の一覧：今の `#hud.phone-port.more-open #sysGroup { … bottom: 126px; … }` の `bottom` を `calc(var(--ctl-h, 100px) + 12px)` に。`#hud.phone-port.more-open #sysGroup > :not(#btnSpeed):not(#btnPause) { display: inline-flex; }` は `#hud.phone-port.more-open #sysGroup > * { display: inline-flex; }` に（早送り・停止も一覧に並ぶ）。`> [hidden] { display:none }` は残す。
2. `main.js`：`layoutHud` の縦持ちの所で、`#controls` の高さ（既に `ctl` で測っている）を `$('hud').style.setProperty('--ctl-h', Math.round(ctl.height) + 'px')`。縦持ちでは `btnSpeed` の文字を `早送り×N`（今のまま）、`btnPause` は今のまま（一覧の中で読める）。
3. 確認（`mobile.cjs`）
   - 縦持ちの操作盤の高さ：**110px 以下**（段1の「160px 以下」を置き換える）。操作ボタンの行のボタン（見えているもの）の上端がそろっている（±2px、折り返さない）。横にはみ出さない（`scrollWidth <= innerWidth`）。iPhone SE でも。
   - ［その他］→ 一覧に［早送り］と［停止］がある → ［早送り］を押すと `app.speedIdx` が変わる → ［その他］→［停止］で `app.paused` が true、もう一度で false。一覧の下端が操作盤の上端より上。
   - 縦持ちの操業の窓（案内が出ていても）：**iPhone 13 ≧ 180px、SE ≧ 120px**（今の `minH` の 110／75 を 180／120 に。Pixel 7 の 130 は今のまま）。
   - 今ある縦持ちの確認（早送りを押す所：`#btnMore` → `[data-act=speed]` の流れ）が通ること。
4. lint・test・e2e（PC は変わらないこと）・mobile。STATUS・DECISIONS（C294）・VALIDATION。

## 段2：スマホの配置変更（区画の入れ替えと仕切り） — Sonnet 5.5・high

1. `layout.js` に、スマホ用の保存の形：`ryoshi-game:layout:port:fish` = `{v:1, slots:{top:'sounder', mid:'op', bl:'chart', br:'sonar'}, rows:[0.30, 0.42], split:0.5}`、`ryoshi-game:layout:land:inst` = `{v:1, cols:['chart','sounder','sonar','op'], widths:[0.25,0.30,0.20,0.25]}`。`loadPhoneLayout`／`savePhoneLayout`（読めないときは既定、消さない）。既定は今の数字。
2. `layoutPortraitFish`・`layoutInstruments` が保存を読む（区画の中身の入れ替えと割合）。最小：どの区画も 60px 以上。
3. 編集：スマホでも「その他」に［配置］を出す（今は PC のみ）。押すと海が止まり、各区画に「この区画に出す」の小さな選択（海図・魚探・ソナー・操業）と、区画の境目に仕切り（押せる所 24px、見た目 4px の線と真ん中のつまみ）を出す。区画を選び直すと、選んだ窓が今いる区画と入れ替わる。仕切りのドラッグで割合が変わる（10%〜70% に制限）。［保存］［既定に戻す］［やめる］は PC と同じ帯。
4. 確認（`mobile.cjs`）：縦持ち（操業中）で［配置］→ 上の区画を「海図」にすると海図と魚探が入れ替わる → 仕切りを下へ 40px 動かす → 保存 → 窓の位置が保存どおり、重ならない。横持ちで列の並びを入れ替えて保存。既定に戻すで元に戻る。編集していないとき海図のタップは今までどおり。

## 段3：港を1画面に（スマホ） — Sonnet 5.5・high

1. `screens.js`：スマホ（CSS の `@media (max-width: 900px), (max-height: 520px)`）で、今日の漁の候補の根拠は全部閉じて始める（`open` を付けるのは PC だけ：`window.matchMedia` は screens.js では使わず、CSS で `details[open]` の中身を、スマホでは `.cand.picked` 以外隠す、でもよい。単純な方：`candidateCard` の `open` を `app.isPhone` で切り替え、`app.isPhone` は main.js が `hudMode` と同じ判定で入れる）。
2. 甲板員・イカの選択を `<details class="depart-opts"><summary>出港の設定（甲板員・夕方から）</summary>…</details>` に入れる（中の要素の id・data-act は変えない）。
3. 横持ち（高さ 520px 以下）：今日の漁は2列（海図 最大 200px）、候補は1行（記号・場所・魚・漁法・出港ボタン）とラベル1行。上の帯は1行（潮の形は 96px）。
4. 仲間：`.port-page[data-page=peers]` の中の一覧に `max-height: calc(100dvh - 150px); overflow-y: auto`（ページはスクロールしない）。
5. 海と季節・船・設定：各カードの説明文（`.note`）はスマホでは `<details>` の中（「説明」）に入れるか、CSS で 2行までにする。船の腕前は手際の数字が既に折りたたみ。
6. 確認（`mobile.cjs` の港のページの高さの計測を確認にする）：iPhone 13 横・Pixel 7 縦で、仲間を除く全ページが **1.1 画面以下**。iPhone 13 縦・SE は **1.4 画面以下**（縦の短い画面は海図と候補が縦に並ぶため）。PC の確認（1画面）は今のまま通ること。

## 段4：通しの確認・記録・公開 — Sonnet 5.5・medium（**PLAN_R12 段3 で済ませた**、2026-12-03）

- lint・test・build:page・e2e・mobile・qabot。DECISIONS・STATUS・VALIDATION。公開ページを更新。日報メモ（ユーザーの指示どおり、本文に）。

## 段と担当

| 段 | 内容 | モデル | 考える深さ |
| --- | --- | --- | --- |
| 0 | 舞台を配置から外す・海の様子の窓・仕掛けごとの行 | Sonnet 5.5 | high |
| 1 | 縦持ちの操作盤を1段に・窓の外枠 | Sonnet 5.5 | high |
| 1b | 縦持ちの操作盤を2行に（案A） | Sonnet 5.5 | high |
| 2 | スマホの配置変更（区画の入れ替えと仕切り） | Sonnet 5.5 | high |
| 3 | 港を1画面に（スマホ） | Sonnet 5.5 | high |
| 4 | 通しの確認・記録・公開 | Sonnet 5.5 | medium |

## 未決事項

1. **（2026-12-03・段1・Sonnet）縦持ちの操作盤が 130px に届かない。** ［◀舵］［▼］［段］［▲］［舵▶］の1行にして、余白とボタンの高さを詰める（舵の行 44px・操作ボタン 40px）と、操作盤（`#controls`）全体は **156px**（元は約 220px）。原因：操作盤は3行ある。①舵の行 ②操作ボタンの行（操業開始・流し直し・漁法・印・入港）③システムの行（その他・早送り×・停止）。計画は「約116px」と見積もったが、③の行（約 47px）を数えていなかった。
   - 今の結果：操業の窓の高さ iPhone 13 = 151px（計画の目標 ≧180）、SE = 110px（目標 ≧120）、Pixel 7 = 224px。案内が出ているときの値。元の 124／83 からは上がったが、目標には届かない。
   - 決めてほしいこと（Opus）：③の行をどうするか。案 A：［その他］を操作ボタンの行の6つ目にして、［早送り］［停止］を「その他」の一覧に入れる（操作盤は約 100px になるが、停止が1手増える）。案 B：［早送り］［停止］を操作ボタンの行に入れ、「印」「入港」を「その他」へ。案 C：今のまま（156px）にして、窓の高さの目標を下げる。
   - 確認の数字は今の値（160px 以下）にしてある。段1のそれ以外（▲▼・段名の一覧・見出しの短い名前）は済んだ。
   - **答え（Opus・2026-12-03）：案A。ユーザーの返信「a」による。手順は段1b。**

2. **（2026-12-03・段3のあと・Sonnet）PC の配置の作り直しの要望。決めてほしい点がいくつかあるので、Opus に切り替えてください。** 要望はユーザーの言葉のまま（要点）：
   - 「海の様子」を窓（タブ）にしなくていい。**背景の3Dの海そのもの**を、配置の画面で**ドラッグ＆ドロップ**で動かし、**上に重なっている窓の好きな場所に船の位置を持ってこられる**ようにしたい。船を窓の中に入れるのは変。あくまで背景で、その場所（高さ・横）を動かせるように。
   - 配置を押すと、実際の画面と窓の大きさが変わる。**例：今の画面は左に海図が縦いっぱいなのに、配置に入ると半分の大きさになる。** 配置に入っても今見えている大きさのままにしてほしい。
   - **画面の上の方に窓を置けない。** 上の方にも置けるようにしてほしい。
   - 分かっている原因（コード）：①普段の画面は `fillLayout`（閉じている窓の場所を、隣の窓が埋める：ソナーを閉じていると海図が縦いっぱいになる）で描くが、`startLayoutEdit`（`main.js`）は保存された元の配置 `loadLayout('pc', preset)` をそのまま出す。だから編集に入ると海図が元の大きさ（既定は縦50%）に戻る。②窓を置ける範囲は `layoutWorkspacePC` の `y0`（状態のチップの下端＋6px）から下だけ。上のチップの帯（約 100px）には窓を置けない。③今の「海の様子」は任意の窓 `sea`（`OPTIONAL_PANELS`、保存は `panels.sea`）で、3Dの中心は `scene.setCenter`（`camera.setViewOffset`）で窓の真ん中に合わせている。
   - **決めてほしいこと：**
     1. 背景の船の位置をどう持つか：窓 `sea` をやめて「3Dの中心の点（作業領域の x%・y%）」にし、編集中は背景をドラッグで動かす（ドラッグの取り合い：窓の見出し・隙間・背景のどこを持つと動くか、窓の上は窓が優先か）。保存は preset ごとか全 preset 共通か。「高さや横を調節」は動かすだけか、拡大・縮小（近さ）も要るか。すでに保存された `sea` の窓の扱い（捨てるか、中心の点に直すか）。
     2. 編集に入ったときの大きさ：今見えている配置（`fillLayout` の後）から始めるのは決まり。閉じている窓（ソナー）は、編集中に出すか（海図が半分になる）、出さないか（出さないと置き直せない）。保存するとき、埋められた大きさ（海図が縦いっぱい）をそのまま保存してよいか（あとでソナーを開くと重なる）。
     3. 上の方：窓を画面の一番上まで置けるようにするとき、状態のチップ（中央上）をどうするか（窓の上に重ねる／チップも動かせる／窓を避けて細くする）。`MIN_SIZE`・重なりの判定・既定の配置（今は上の約 100px を空けた 100% の割り）との関係。
   - 試験のとき：既存の e2e（R9段8・R11段0）と `layout.test.js` を、新しい決めに合わせて直す必要がある。
   - 次の段は Opus（high）で決めて `PLAN_R12.md` に書き、その後 Sonnet 5.5（high）で作る。
   - **答え（Opus・2026-12-03）：`docs/PLAN_R12.md` に決めた。** 海の様子の窓はやめ、背景の船の映る点 `boat` を編集でドラッグ（窓のない所か「船」の印）。編集は見えている大きさから始め、閉じている窓は埋めている窓といっしょに動く（`unfillLayout`）。作業領域は画面の上から、チップは上の帯の一番広い隙間へ。段4（通しの確認）は PLAN_R12 段3 にまとめた。
