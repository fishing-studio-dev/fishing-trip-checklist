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

## 段1：縦持ちの操作盤を1段に・窓の外枠 — Sonnet 5.5・high

1. `index.html`：`#helmGroup` に、縦持ち用の［▼］［段名］［▲］を足す（`<button class="ctl port-only" data-act="throttleDown">▼</button>` など。段名のボタンは `id="throttleName" data-act="throttleMenu"`）。
2. CSS：`#hud.phone-port .helm-mid { display:none }`（レバーを隠す）、`.port-only { display:none }`、`#hud.phone-port .port-only { display:inline-flex }`、`#hud.phone-port .rudder-btn { min-height: 48px; flex-direction: row }`、操作盤の行の高さ 52px。
3. `main.js`：`throttleName` の文字をレバーの今の段の名前に（`updateHelmGauges` で）。`throttleMenu` で、レバーの段の一覧（全速〜後進）を小さな窓で出し、押した段に `throttleSet`、外を押すと閉じる。
4. 見出し：`@media (pointer: coarse) { .panel-head { min-height: 32px; font-size: 12px } }`。海図・魚探の見出しの文字は、見出しの幅が 220px 未満なら短い名前（`chartTitle`・`sounderTitle` を書くところで幅を見る。幅は `layoutHud` のときに測って `app.narrowHeads` に覚える）。
5. 確認（`mobile.cjs`）：縦持ちで操作盤（`#controls`）の高さが 130px 以下。▲▼で段が変わる（`voyage.boat.throttle`）。段名を押して一覧から「半速」を選ぶと半速になる。縦持ちの操業中の窓の高さ：iPhone 13 ≧ 180px・SE ≧ 120px（案内が出ていても）。今ある縦持ちの確認（舵の押し続け・レバーのタップ）は、新しいボタンに合わせて直す（レバーの確認は横持ちだけで行う）。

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

## 段4：通しの確認・記録・公開 — Sonnet 5.5・medium

- lint・test・build:page・e2e・mobile・qabot。DECISIONS・STATUS・VALIDATION。公開ページを更新。日報メモ（ユーザーの指示どおり、本文に）。

## 段と担当

| 段 | 内容 | モデル | 考える深さ |
| --- | --- | --- | --- |
| 1 | 縦持ちの操作盤を1段に・窓の外枠 | Sonnet 5.5 | high |
| 2 | スマホの配置変更（区画の入れ替えと仕切り） | Sonnet 5.5 | high |
| 3 | 港を1画面に（スマホ） | Sonnet 5.5 | high |
| 4 | 通しの確認・記録・公開 | Sonnet 5.5 | medium |

## 未決事項

（なし）
