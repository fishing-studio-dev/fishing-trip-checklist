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

## 段4（計画役・済み）：漁の動きと釣れた魚の絵

- `ui/fish2d.js`（新）：魚を横から見た姿で描く。21 種を形（体の高さ・頭の丸み・尾の形・背びれ）と色・模様（アジの黄色い線、サバの波模様、ブリ・ヒラマサの黄色い帯、マダイの青い点、キジハタの橙の点、アカハタの赤い帯、イカ 2 種 ほか）で描き分ける（`FISH_LOOK`）。長さは重さから（`fishCm`）。試し描き：`docs/plan_r18/fish.html?fit=1`。
- `ui/boat2d.js`：
  - **釣果の箱**：海にいて魚が 1 尾でもあれば、ふたの無い白い箱（氷）を甲板に置き、魚種の割合で 6 尾まで並べる（`st.hold`）。
  - **取り込み**：糸が海に入る所でしぶき → 魚種の姿で弧を描いて箱へ（0.9 秒）→ 箱の上で 2.6 秒はねる（`st.newLandings` の 1 尾ずつ）。
  - **竿**：漁法（`st.method`）と段階（`hlLines[i].phase`）で動きを変える。回収・やり取りは魚の数（`hooked`）だけ曲がり、糸の入る所が白く泡立つ。ジギングはしゃくり上げ、根魚は底たたき、イカは大きくゆっくり誘って止める、泳がせ・落とし込みは糸が離れた所で生き餌が泳ぐ、サビキ（`sabiki`）は穂先がふるえる、根掛かり（`snag`）は曲がったまま。
  - **人**：`work` が `jig`（しゃくる）・`fight`（のけぞって耐える）・`prep`（かがんで仕掛けを作る）・`retrieve`・`unhook` で姿勢と手が変わる。
- 絵は景色に渡された値を写すだけで、魚群の状態は読まない（方針どおり）。

## 段5（Sonnet・medium）：段4のつなぎ込み・テスト・記録

絵のコード（`game/src/ui/fish2d.js`・`boat2d.js`）と `docs/plan_r18/dev.html`・`fish.html`・`docs/DECISIONS.md`（C404）は計画役がコミット済み。絵のコードの中身は変えない。

1. `game/src/ui/main.js`：
   - `function consumeEvents` の定義のすぐ上（モジュールの階層）に `const landedNow = []; // fish landed since the last frame, for the sea picture: { species, kg }` を足す。
   - `consumeEvents` の中の `landed += ev.fish.length;` の次の行に `for (const f of ev.fish) landedNow.push({ species: f.species, kg: f.kg });` を足す。
   - `frame` の中の
     ```js
         const n = consumeEvents(v);
         if (n) newLandings = [n];
     ```
     を
     ```js
         const n = consumeEvents(v);
         if (n) newLandings = landedNow.slice(0, 12);
         landedNow.length = 0;
     ```
     に直す。
   - `function consumeEvents` のすぐ上に次の関数を足す：
     ```js
     /** The catch aboard for the sea picture: one entry per species with its count and mean weight. */
     function holdForScene(v) {
       const out = [];
       for (const [species, c] of Object.entries(v.hold.counts)) {
         let n = 0;
         let kg = 0;
         for (const [size, k] of Object.entries(c)) {
           const sz = SPECIES[species].sizes[size];
           if (!k || !sz) continue;
           n += k;
           kg += k * sz.kg;
         }
         if (n) out.push({ species, n, kg: kg / n });
       }
       return out;
     }
     ```
   - `scene.render({ … })` の中：
     - `hlLines:` の行の `({ station: stationOfLine(l), active: […].includes(l.phase), depth: l.depth })` を `({ station: stationOfLine(l), active: ['drop', 'fish', 'adjust', 'retrieve', 'fight', 'jig', 'sabiki', 'snag'].includes(l.phase), depth: l.depth, phase: l.phase, hooked: l.hooks ? l.hooks.filter((h) => h.fish).length : 0 })` に直す。
     - `trollLines:` の行の返すオブジェクトに `phase: l.phase` を足す（ほかはそのまま）。
     - `murk:` の行の次に 2 行足す：
       ```js
               method: atSea && v.op && (isOperating(v) || isTrolling(v) || isLonglining(v)) ? v.op.methodId : null,
               hold: atSea ? holdForScene(v) : null,
       ```
   - `working` の式（`{ haul: 'retrieve', fight: 'retrieve', deploy: 'unhook' }[busy.phase] || busy.phase`）を、一本釣りの仲間（`hl` があるとき）は `fight` をそのまま渡すように直す：`let working = busy ? (hl ? busy.phase : { haul: 'retrieve', fight: 'retrieve', deploy: 'unhook' }[busy.phase] || busy.phase) : null;`
   - `active` に段階を足したことで e2e の見た目以外の数字が変わらないこと（`simgolden` が同じ）を確かめる。
2. `game/tests/fish2d.test.js`（新）：
   - 「every species has a look」：`core/data.js` の `SPECIES` の id がすべて `FISH_LOOK` にある。`FISH_LOOK` の id がすべて `SPECIES` にある。
   - 「fishCm grows with the weight; fishUnits stays between 0.07 and 0.6」：`fishCm('buri', 5) > fishCm('buri', 2)`、`fishCm('aji', 0.25)` は 20〜35、`fishCm('buri', 5)` は 65〜95。全種で `fishUnits(id, 0.01) >= 0.07`、`fishUnits(id, 80) <= 0.6`。
   - 「drawFish draws every species without an error」：何でも受ける偽の ctx（`new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : typeof k === 'string' ? (t[k] !== undefined ? t[k] : () => {}) : undefined), set: (t, k, v) => { t[k] = v; return true; } })`）に、全種を `len` 12・40・200、`flap` −1・0・1 で描いて例外が出ない。
3. 確かめ（`game/` の中で、同時に走らせない）：`npm run lint`、`npm test`（434 + 3 = 437 件）、`npm run build:page`、`npm run e2e`（199/199）、`node tests/e2e/mobile.cjs`（156/156）、`node tools/simgolden.mjs`（前と同じ）。絵の中身に関わる落ち方は直さず「未決事項」に書いて止まる。
4. 記録：`docs/STATUS.md` のいちばん上に 1 行（「（2026-12-06）PLAN_R18 段4・段5：漁の動きと釣れた魚が景色で見える（C404）。…数字…。次：ユーザーの試遊」）。`docs/VALIDATION.md` の最後に「## PLAN_R18 段4・段5（漁の動きと釣れた魚の絵）の確かめ（2026-12-06）」。計画役が測った 1 コマ（GPU なしの試験機、960×540）：12〜25ms。
5. コミットして push（`game/src/ui/main.js`・`game/tests/fish2d.test.js`・`docs/STATUS.md`・`docs/VALIDATION.md`）。公開版の出し直しは計画役が行う。

## 未決事項

1. **雨**：ゲームの天気（晴れ・くもり・時化・霧）に雨が無い。絵だけに雨を足すと中身と食い違うので、今は描かない。雨の日を入れるなら天気の作り（`core/sea.js weatherOf`）から足す（別の計画）。
2. PLAN_R17 の未決事項 3（視野の外の鳥山の印）・4（ほかの船）はそのまま残っている。
3. **もっと先の絵**（計画役の案。ユーザーが試してから決める）：延縄の枝に掛かった魚が上がってくる所、タモ・ギャフ、生き餌の桶の中の魚、イカの墨、スマホの小さい画面での魚の見え方。
