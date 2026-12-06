# PLAN_R18：景色を素直な写真ふうに（四季・天気・船の作り込み・漁の動き）

## ユーザーの決定（2026-12-06）

- 景色は**素直な写真ふう**のリアル調。**四季と天気をしっかり**絵に出す。
- 船が景色から浮いている（画風が違う）ので、**船の絵もしっかり作り込む**。
- 最終的には、**どんな漁をしているか・何が釣れたかが、景色の絵だけで分かる**品質にする。
- 記録：`docs/DECISIONS.md` C400〜C403。画風 24（C394）はやめる。枠（視点・陸の形・太陽と月）は PLAN_R17 のまま。

## 役割（C395 のまま）

- 絵を描くコード（`game/src/ui/scenery.js`・`sceneTex.js`・`scene2d.js`・`boat2d.js`）は計画役が本番の形で書く。
- Sonnet はつなぎ込み・テスト・記録だけを行う。絵のコードの中身は変えない（lint の直しを除く）。

## 段1（計画役・済み）：景色（空・雲・海・陸・港）

- `ui/scenery.js`：色の作り（`paletteAt(ph, { season, weather, visibility, wind, swell, murk })`）。時刻の 4 つの鍵 → 季節（`SEASON_LOOK`）→ くもり 0.7／時化 0.9 → 時化明けのにごり → かすみ → 霧 → 濃さ・明るさ。返す数：`overcast`・`fog`・`wave`（calm <2.3m/s、chop >6.8m/s）・`whitecap`・`mirror`・`amp`・`swell`・`murk` ほか。太陽の高さは昼の長さから。
- `ui/sceneTex.js`（新）：雲（空ひとまわりの絵。季節と天気で種類を選ぶ `cloudLayers`）、海の波の模様（`seaTile`）、陸の木の模様（`landTile`）、泡（`foamPuffs`）。
- `ui/scene2d.js`：空 → 陸の形 → 海 → 陸 → 目印 → 岸の灯 → 海の合図（鳥山・ナブラ・潮目・ブイ）→ 港 → 航跡 → 船 → 霧。動く物は 1 秒 12 コマ。
- 試し描きの道具：`docs/plan_r18/dev.html`（`?cells=season=summer,clock=9;…&cols=&w=&h=`）。

## 段2（計画役・済み）：船（和船・中型）

- `ui/boat2d.js`：幅 1・長さ 3.0 の斜め投影（奥行き 0.6・高さ 0.8・細り 0.16）。船体（船べりの厚み・肋骨・すのこ／緑の甲板）、操舵室、装備（竿・自動釣り機・電動リール・曳き縄の竿と張り出し・延縄の鉢・揚げ縄機・魚箱・灯）、人（立ち姿・麦わら帽子／帽子・手の動き）。
- 船と乗っている物は別の層に描き、景色の光・色かぶり・粒子を全体にかけてから海に置く。船のまわりの海に影・水中の船体の明るさ・泡。

## 段3（Sonnet・medium）：つなぎ込み・テスト・記録

絵のコード 4 本と `docs/plan_r18/dev.html`・`docs/DECISIONS.md`（C400〜C403）・`docs/PLAN_R17.md` は計画役が書き終えている。作業ツリーに未コミットで置いてあるので、そのまま使う。

1. `game/src/ui/main.js` の `scene.render({ … })`（「weather:」の行の次）に 3 行足す：
   ```js
        windDir: atSea ? v.world.cond.windDir : 0.7,
        swell: !!(atSea && v.world.cond.weather && v.world.cond.weather.typhoon),
        murk: !!(atSea && v.world.cond.afterRough),
   ```
   ほかの行は変えない。
2. `game/tests/scenery.test.js`：
   - 「paletteAt: cached, …」の `assert.equal(cloudy.overcast, 1);` を `assert.equal(cloudy.overcast, 0.7);` に直し、次の行に `assert.equal(paletteAt(12, { weather: 'rough' }).overcast, 0.9);` を足す。
   - テストを 3 つ足す（名前は英語、ほかと同じ書き方）：
     - 「paletteAt: the four seasons give four different seas and lands」：`['spring','summer','autumn','winter']` の `seaMid` が 4 つとも違う、`landLit` が 4 つとも違う。春・秋・冬は `accentK > 0`、夏は `accentK === 0`。
     - 「paletteAt: wind makes the waves, a typhoon's swell and the murk after a rough day」：`wind: 1` は `wave === 'calm'` で `mirror > 0`、`wind: 4` は `'normal'`、`wind: 9` は `'chop'` で `whitecap > 0.5`。`{ swell: true }` の `amp` は無しの 1.35 倍（誤差 1e-9）。`{ murk: true }` は `id` と `seaMid` が無しと違い、`murk === 1`。
     - 「tune and lit: grey stays grey, white light changes nothing」：`tune('#808080', 1.5, 1)` は `'#808080'`、`lit('#336699', '#ffffff')` は `'#336699'`（大文字小文字は実際の返り値に合わせる）。この 2 つが実際の返り値と合わないときは、合わない assert だけ書かずに報告へ書く（絵のコードは直さない）。
3. `game/tests/` と `game/tools/` の中で、景色の古い言葉（「15 コマ」「画風 24」「ペンの線」「poster」）を説明に使っているコメントがあれば、「リアル調（PLAN_R18）」「1 秒 12 コマ」に直す。無ければ何もしない。
4. 確かめ（`game/` の中で、同時に走らせない）：`npm run lint`（クリーン）、`npm test`（431 + 3 = 434 件）、`npm run build:page`、`npm run e2e`、`node tests/e2e/mobile.cjs`、`node tools/simgolden.mjs`（前と同じ：core 90300dee / 8025d9d3 / e6514191 / cae1a2a2）。e2e・mobile で落ちた項目が絵の中身（色・形）に関わるなら直さず「未決事項」に書いて止まる。景色と関係のない落ち方が同じ内容で 2 回続いたら同じく止まる。
5. 記録：
   - `docs/STATUS.md`：「現在の段階」のいちばん上に 1 行。「（2026-12-06）PLAN_R18 段1〜3：景色が素直な写真ふうになった（C400〜C403）。四季・天気（晴れ・くもり・時化・霧・台風のうねり・時化明けのにごり）・船の作り込み。…数字…。次：計画役（high）：段4（漁の動きと釣れた魚を絵で）」。その下の「リアル調の見本 10 案…ユーザーの返事待ち」の行は「（済み・C400 で決定）」を頭に付ける。
   - `docs/VALIDATION.md` の最後に「## PLAN_R18 段1〜3（景色を素直な写真ふうに）の確かめ（2026-12-06）」：上の確かめの結果と数字、`dist/ryoshi-game.html` の大きさ。計画役が測った 1 コマの時間（GPU なしの試験機、`getImageData` まで含む）：640×360 で 6.6〜11.8ms、1280×720 で 15〜32ms（晴れ 15〜19、くもり・時化 24〜32）。最初の 1 コマは 0.4〜2.0 秒（雲の絵を作る）。
6. コミット（`game/src/ui/*.js`・`game/tests/scenery.test.js`・`docs/` の変更と `docs/plan_r18/`・`docs/PLAN_R18.md` をまとめて）して push（ブランチ `ccr-54e180b6-f3sg4p`）。公開版の出し直しは計画役が行う。

## 段4（計画役・high → Sonnet・medium）：漁の動きと釣れた魚を絵で

- 計画役が描く：漁法ごとの動き（一本釣り・泳がせ・イカ・根魚・ジギング・曳き縄・延縄の投入と揚げ・落とし込み）。竿の曲がり、糸の角度、しゃくり、取り込み、タモ、魚を外す、仕掛けを入れる。
- 釣れた魚を魚種ごとに見分けられる形と色で描く（21 種）。甲板・魚箱に見える形で残す。
- Sonnet がつなぐ：`newLandings` に魚種と大きさ（`ev.fish[{ species, size }]`）、漁法（`methodId`）と段階（`phase`）を景色へ渡す。テスト。
- 段4の細かい手順は、段3が終わってから計画役がここに書き足す。

## 未決事項

1. **雨**：ゲームの天気（晴れ・くもり・時化・霧）に雨が無い。絵だけに雨を足すと中身と食い違うので、今は描かない。雨の日を入れるなら天気の作り（`core/sea.js weatherOf`）から足す（別の計画）。
2. PLAN_R17 の未決事項 3（視野の外の鳥山の印）・4（ほかの船）はそのまま残っている。
