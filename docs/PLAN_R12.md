# PLAN_R12 — PC の配置の作り直し（背景の船を動かす・編集は見えている大きさのまま・上の方にも置ける）

作成：2026-12-03（Opus 5.5）。もとはユーザーの要望（PLAN_R11 未決事項2）。PLAN_R11 段4（通しの確認・記録・公開）は、この計画の段3にまとめる。

## ユーザーの要望（要点）

1. 「海の様子」を窓（タブ）にしなくていい。背景の3Dの海そのものを、配置の画面でドラッグして、上に重なっている窓の好きな場所に船が映るようにしたい（船を窓の中に入れるのは変）。
2. 配置を押すと窓の大きさが変わる（左の海図が縦いっぱいなのに、配置に入ると半分になる）。今見えている大きさのままにしてほしい。
3. 画面の上の方に窓を置けない。置けるようにしてほしい。

## 決めたこと（Opus）

- **決定1（背景の船）：** 窓 `sea` をやめる。代わりに「船の映る点」`boat: [x, y]`（作業領域の %、0〜100）を、窓の配置と同じ保存 `ryoshi-game:layout:pc:<preset>` に `{v:1, panels, boat}` で持つ（preset ごと：探すと釣るでは窓の並びが違うので、船の良い場所も違う）。`boat` がないときは今までどおり画面の真ん中（ずらしなし）。
  - 編集中は、画面に「船」の丸い印（直径44px）を出す。**印をドラッグするか、窓のない所（背景）をドラッグすると、船の映る点が動く**（動いた分だけ動く）。窓の上は窓のドラッグが優先。印は窓より手前なので、窓の下に隠れた船もつかめる。
  - 動かすのは位置だけ（拡大・縮小はしない：カメラの近さが変わると操船の見え方が変わるため、今回は入れない）。
  - 前に保存した `panels.sea`（海の様子の窓）は、その窓の真ん中を船の点として読む（次に保存したとき `sea` は消え `boat` になる）。保存は消さない。
  - 編集の帯に［船を真ん中に］を足し、［海の様子の窓を出す／しまう］はなくす。
- **決定2（編集は見えている大きさから）：** 編集に入ったら、今の画面と同じ配置（`fillLayout` の後、窓の隙間 8px も同じ）から始める。
  - 閉じている窓（例：ソナー）は編集中も出さない。その場所を埋めている窓（例：海図）を動かしたり大きさを変えたりすると、閉じている窓の場所も**同じ割合でいっしょに動く**（保存では、埋める前の大きさに戻して覚える：新しい純関数 `unfillLayout`）。だから、あとでソナーを開くと、海図とソナーが元の割合で分け合う（重ならない）。
  - 例：探す（ソナーを閉じている）で海図は縦いっぱい `[0,0,32,100]`。編集で幅を 40% にして保存すると、海図 `[0,0,40,56]`・ソナー `[0,56,40,44]` と覚える。
  - メッセージの欄は、空でも編集中は出す（置けるように）。
- **決定3（上の方）：** 作業領域を画面の一番上（上端から 8px）からにする。状態のチップ（日・針路・水深など）は、**上の帯で窓のない一番広い横の隙間**に置く（隙間が 300px 未満なら、真ん中で窓の上に重ねる：濃い背景つき）。既定の配置の % はそのまま（左右の列が上まで伸び、真ん中の上はチップの場所になる）。今までに保存した配置は、作業領域が上に広がった分だけ少し上に伸びる（% で覚えているため。消さない）。
  - 案内（はじめての航海）と短いお知らせ（toast）は、チップの下に出す（今は作業領域の上端）。

## 段1：配置の純関数（`layout.js`）と単体テスト — Sonnet 5.5・medium

ファイル：`game/src/ui/layout.js`、`game/tests/layout.test.js`。

1. `OPTIONAL_PANELS` を消す。`MIN_SIZE` から `sea` を消す。先頭の DEFAULT_LAYOUTS のコメントの「optional `sea` window」の部分を「3Dの船の映る点は boat で持つ」に直す。`loadLayout` の `(base[k] || OPTIONAL_PANELS[k])` は `base[k]` だけにする（保存に `sea` があっても読まない）。
2. `fillLayout` を次の `fillSteps` に置き換え、`fillLayout` はその `out` を返すだけにする（結果は今と同じ。既存のテストがそのまま通ること）。

```js
/** fillLayout with a record of each step: which window that is not there gave its place to which neighbour. */
export function fillSteps(layout, present) {
  const out = {};
  const steps = [];
  for (const [k, v] of Object.entries(layout)) if (present.includes(k)) out[k] = v.slice();
  for (const [k, v] of Object.entries(layout)) {
    if (present.includes(k)) continue;
    for (const [nk, nv] of Object.entries(out)) {
      const t = touches(v, nv);
      if (!t) continue;
      let u;
      if (t === 'v') {
        const y0 = Math.min(v[1], nv[1]);
        const y1 = Math.max(v[1] + v[3], nv[1] + nv[3]);
        u = [nv[0], y0, nv[2], y1 - y0];
      } else {
        const x0 = Math.min(v[0], nv[0]);
        const x1 = Math.max(v[0] + v[2], nv[0] + nv[2]);
        u = [x0, nv[1], x1 - x0, nv[3]];
      }
      steps.push({ hidden: k, into: nk, pre: nv.slice(), hid: v.slice(), union: u.slice() });
      out[nk] = u;
      break;
    }
  }
  return { out, steps };
}

export function fillLayout(layout, present) {
  return fillSteps(layout, present).out;
}

const mapBox = (from, to, b) => {
  const sx = to[2] / from[2];
  const sy = to[3] / from[3];
  return [to[0] + (b[0] - from[0]) * sx, to[1] + (b[1] - from[1]) * sy, b[2] * sx, b[3] * sy].map((n) => Math.round(n * 100) / 100);
};

/**
 * The layout to keep after an edit that started from fillLayout(base, present): the edited boxes of the windows shown, and each
 * window that was not there put back inside the window that held its place, in the same share (it moves and grows with it).
 */
export function unfillLayout(base, present, edited) {
  const { steps } = fillSteps(base, present);
  const res = {};
  for (const [k, v] of Object.entries(base)) res[k] = v.slice();
  for (const k of present) if (edited[k]) res[k] = edited[k].slice();
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i];
    const cur = res[s.into];
    res[s.into] = mapBox(s.union, cur, s.pre);
    res[s.hidden] = mapBox(s.union, cur, s.hid);
  }
  return res;
}
```

3. 船の点の読み書き：

```js
const pct = (n) => Math.max(0, Math.min(100, n));

/** Where the 3D boat is shown in the workspace ([x, y] in percent), or null (the middle of the screen). An old 「海の様子」 window counts as its middle. */
export function loadBoat(mode, preset, storage = globalThis.localStorage) {
  try {
    const raw = storage && storage.getItem(KEY(mode, preset));
    if (!raw) return null;
    const o = JSON.parse(raw);
    if (!o || o.v !== 1) return null;
    const b = o.boat;
    if (Array.isArray(b) && b.length === 2 && b.every((n) => Number.isFinite(n) && n >= 0 && n <= 100)) return [b[0], b[1]];
    const s = o.panels && o.panels.sea;
    if (Array.isArray(s) && s.length === 4 && s.every((n) => Number.isFinite(n)) && s[2] > 2 && s[3] > 2) return [pct(s[0] + s[2] / 2), pct(s[1] + s[3] / 2)];
    return null;
  } catch {
    return null;
  }
}
```

   `saveLayout(mode, preset, panels, storage = globalThis.localStorage, boat = null)`：`panels` から `sea` を除いて `{ v: 1, panels, ...(boat ? { boat: [boat[0], boat[1]] } : {}) }` を書く。

4. テスト（`layout.test.js` に足す）：
   - `fillSteps(defaultLayout('pc','search'), ['chart','sounder','op','msgs']).steps` は1つで `{hidden:'sonar', into:'chart', union:[0,0,32,100]}`。
   - `unfillLayout`（base＝探すの既定、present＝ソナー以外）：edited が埋めた結果そのまま → base と同じ。edited chart `[0,0,40,100]` → chart `[0,0,40,56]`・sonar `[0,56,40,44]`。edited chart `[0,0,32,80]` → chart `[0,0,32,44.8]`・sonar `[0,44.8,32,35.2]`。edited chart `[10,10,32,90]` → chart `[10,10,32,50.4]`・sonar `[10,60.4,32,39.6]`。他の窓（sounder・op・msgs）は edited のまま。
   - `loadBoat`：保存なし → null。`{v:1,panels:{},boat:[30,40]}` → `[30,40]`。`boat:[120,40]` → null。`panels.sea:[32,0,30,60]`（boatなし）→ `[47,30]`。壊れたJSON → null（保存は消えていない）。
   - `saveLayout(...,storage,[30,40])` で `boat:[30,40]`、`saveLayout(...,storage)` で `boat` なし。`panels.sea` を渡しても書かれない。
   - `loadLayout` は保存に `sea` があっても返す配置に `sea` を含まない。
   - 前の `OPTIONAL_PANELS`・`sea` を使うテストは、この決めに合わせて消すか直す。

確認：`npm run lint`・`npm test` が通る。

## 段2：画面（PC の配置の編集・背景の船・上の帯） — Sonnet 5.5・high

ファイル：`game/src/ui/main.js`、`game/index.html`、`game/styles.css`、`game/tests/e2e/playthrough.cjs`。

1. **海の様子の窓をなくす：** `index.html` の `#seaPanel` を消す。`styles.css` の `.sea-panel` の規則（`#hud .sea-panel …` の4行と、`#hud.editing … .sea-panel` の部分）を消す。`main.js`：`OPTIONAL_PANELS` の import、`case 'layoutSea'`、`#layoutSeaBtn`、`EDIT_PANELS` の `sea`、窓のループの `['sea','seaPanel']`、`$('seaPanel')` の行を消す（スマホの枝の `app.seaCenter = null` と `scene.setCenter(null)` は残す）。
2. **見えている窓の一覧を関数に：**

```js
function presentPanels(forEdit = false) {
  const p = [];
  if (!$('chartPanel').hidden) p.push('chart');
  if (!$('sonarPanel').hidden) p.push('sonar');
  if (!$('sounderPanel').hidden) p.push('sounder');
  if (!$('opPanel').hidden) p.push('op');
  if (forEdit || $('msgs').childElementCount) p.push('msgs');
  return p;
}
```

3. **`startLayoutEdit`（PC）：** `const base = loadLayout('pc', preset); const present = presentPanels(true); layoutEdit = { preset, base, present, panels: fillLayout(base, present), boat: loadBoat('pc', preset), wasPaused: app.paused };`。帯の中身：

   `<b>配置を変える（探す）</b><span class="note">窓の見出しをドラッグで移動、右下の角で大きさ。「船」の印か、窓のない所をドラッグすると、船の映る場所が動きます。海は止まっています。</span>`＋（閉じている窓があるとき）`<span class="note">閉じている窓（ソナー）は、その場所を埋めている窓といっしょに動きます。</span>`＋ボタン［保存］［船を真ん中に］(`data-act="layoutBoatCenter"`)［既定に戻す］［やめる］。閉じている窓＝`['chart','sonar','sounder','op']` のうち `base` にあって `present` にないもの。名前は {chart:'海図', sonar:'ソナー', sounder:'魚探', op:'操業'}、複数は「・」でつなぐ。

4. **`layoutWorkspacePC`：**
   - `y0` を `gapOuter`（8）にする（チップの下端ではなく画面の上から）。
   - `const present = layoutEdit ? layoutEdit.present : presentPanels(false);`、`const lay = layoutEdit ? layoutEdit.panels : fillLayout(lay0, present);`、`boxesOf(lay, wsW, wsH, 8)`（編集中も隙間 8px：普段と同じ大きさ）。
   - 船の点：`const boat = layoutEdit ? layoutEdit.boat : loadBoat('pc', preset); app.seaCenter = boat ? { x: wsX + (boat[0] / 100) * wsW, y: y0 + (boat[1] / 100) * wsH } : null; if (scene) scene.setCenter(app.seaCenter);`
   - 船の印：編集中だけ `#boatHandle` を出し、`left/top` を `app.seaCenter`（null なら `{x: appR.width / 2, y: appR.height / 2}`）にする。編集でないときは `hidden`。
   - 窓を置いたあと `placeChips(appR, wsX, y0, boxes)`（下の 6）。
   - 案内 `#guide` の `top` と `#toast` の `top` は、`chipsBottom = $('hudTop').getBoundingClientRect().bottom - appR.top` から `+4`・`+6` にする（今の `y0 + 4`・`y0 + 6` の置き換え）。
5. **背景の船のドラッグ（PC の編集の pointerdown／pointermove）：**
   - `index.html` の `#hud` の中に `<div id="boatHandle" class="boat-handle" hidden title="船の映る場所（ドラッグで動かす）">船</div>` を足す。
   - CSS：`.boat-handle { position: absolute; width: 44px; height: 44px; margin: -22px 0 0 -22px; border-radius: 50%; border: 2px dashed var(--accent); background: rgba(10,26,43,.6); color: var(--accent); font-weight: 700; display: flex; align-items: center; justify-content: center; z-index: 8; cursor: grab; touch-action: none; } .boat-handle[hidden] { display: none; }`
   - pointerdown（`layoutEdit` のとき、今の `#editBar` の除外の次）：`t.closest('#boatHandle')` か、どの `EDIT_PANELS` の中でもなく `t.closest('#editBar,#hudTop,#controls,.modal')` でもないとき → `layoutDrag = { name: 'boat', x: ev.clientX, y: ev.clientY, start: boatNow() }`、`ev.preventDefault()`。`boatNow()` は `layoutEdit.boat` か、null なら画面の真ん中の作業領域の % `[((appW / 2 - app.ws.x) / app.ws.w) * 100, ((appH / 2 - app.ws.y) / app.ws.h) * 100]`（appW/appH は `#app` の大きさ）。
   - pointermove：`d.name === 'boat'` なら `dx, dy`（今と同じ % の計算）で `layoutEdit.boat = [round1(clamp(start[0] + dx)), round1(clamp(start[1] + dy))]`（0〜100、小数1桁）、`layoutDirty = true; layoutHud();`。窓の処理には進まない。
   - `case 'layoutBoatCenter'`：`layoutEdit.boat = null`、再配置、toast「船を画面の真ん中に戻しました（保存を押すと決まります）」。
6. **チップの置き場所（`placeChips`）：**

```js
function placeChips(appR, wsX, y0, boxes) {
  const top = $('hudTop');
  top.style.transform = 'none';
  top.style.maxWidth = 'none';
  top.style.minWidth = '0';
  let bandH = top.offsetHeight + 8;
  for (let pass = 0; pass < 2; pass++) {
    const blocks = Object.values(boxes).filter((b) => y0 + b.top < bandH).map((b) => [wsX + b.left, wsX + b.left + b.width]).sort((a, b) => a[0] - b[0]);
    let x = 8;
    let best = [8, 8];
    for (const [l, r] of blocks) {
      if (l - x > best[1] - best[0]) best = [x, l];
      x = Math.max(x, r);
    }
    if (appR.width - 8 - x > best[1] - best[0]) best = [x, appR.width - 8];
    const wide = best[1] - best[0] >= 300;
    top.classList.toggle('over', !wide);
    if (wide) {
      top.style.left = `${best[0] + 6}px`;
      top.style.right = `${appR.width - best[1] + 6}px`;
    } else {
      top.style.left = '50%';
      top.style.right = 'auto';
      top.style.transform = 'translateX(-50%)';
      top.style.maxWidth = 'min(640px, calc(100% - 16px))';
    }
    const h = top.offsetHeight + 8;
    if (h <= bandH) break;
    bandH = h;
  }
}
```

   CSS：`#hud.ws .hud-top.over { z-index: 7; background: rgba(6,20,33,.88); border-radius: 10px; padding: 4px 6px; }`。スマホの枝（`layoutWorkspacePC` を呼ばない方）では `hudTop` の `left/right/transform/maxWidth/minWidth` を `''` に戻し、`over` を外す（スマホの CSS が効くように）。
7. **既定に戻す・保存：** `case 'layoutReset'`（PC）：`layoutEdit.base = defaultLayout('pc', preset); layoutEdit.panels = fillLayout(layoutEdit.base, layoutEdit.present); layoutEdit.boat = null;`（保存を消す今の動きはそのまま）。`commitLayoutEdit(panels)`：`saveLayout('pc', layoutEdit.preset, unfillLayout(layoutEdit.base, layoutEdit.present, panels), undefined, layoutEdit.boat)`。重なりの確認（`overlapsOf`）と［並べ直す］（`packLayout`）は、見えている窓（`layoutEdit.panels`）だけで今どおり。
8. **e2e（`playthrough.cjs` の R11段0 の部分 955〜997行あたりを置き換え）：**
   - R12：編集に入っても、海図・魚探・操業の窓の位置と大きさが変わらない（±2px）。ソナーを閉じた状態（ソナーが開いていれば閉じるボタンで閉じる）で測り、海図が縦に伸びていること（海図の高さ＞作業領域の高さの 80%）と、編集に入っても同じ（±2px）を確かめる。［やめる］で出る。
   - R12：編集で「船」の印を (+120, −60)px ドラッグすると `app.seaCenter` がその分動く（±4px）。次に、窓のない所（`elementFromPoint` で `.panel,#msgs,#editBar,#hudTop,#controls,#boatHandle` の中でない点を、画面の 30〜70% の範囲で 20px ごとに探す）を (−40, +30)px ドラッグすると、さらにその分動く（±4px）。
   - R12：保存すると編集が終わり、保存に `boat:[x,y]`（数）があり、`window.__ryoshi.relayout()` のあとも `app.seaCenter` が同じ（±2px）。
   - R12：［船を真ん中に］→保存で `app.seaCenter` が null、保存に `boat` がない。
   - R12：既定の配置（1280×800）で、海図の上端が画面の上から 16px 以内、チップ（`#hudTop`）が海図・魚探の窓と重ならず、`over` が付いていない。
   - 編集中に帯も案内も窓の見出しを隠さない、という今の確認は残す（`sea` の部分は消す）。
   - 最後に保存を消して `relayout()`、`app.seaCenter` が null に戻る。
   - R9段8 の確認（窓の移動・大きさ・保存）は通ること（編集中も隙間 8px になったので、数がずれたら許容幅だけ直す）。

確認：`npm run lint`・`npm test`・`npm run build:page`・`npm run e2e`（PC、全部通る）・`node tests/e2e/mobile.cjs`（スマホは変えていないので今のまま通る）。

**実施メモ（段2、2026-12-03）：** 「海図を大きく」の既定（海図・魚探・ソナーで上の幅が埋まる）では 300px の隙間がなく、`over` のチップが海図の見出しのボタン（表示・印など）を覆って押せなくなった（e2e で7件失敗）。そこで、隙間がないときは `over` で重ねず、**窓をチップの下から並べる**（前の動き）ことにした（`placeChips` が隙間の有無を返し、`layoutWorkspacePC` が y0 をチップの下に下げて並べ直す）。`.hud-top.over` の CSS は消した。「船」の印は `scene.boatScreen()`（船を画面に投影した位置）に置く（カメラが船の22m先を見ているため、画面の中心より下に船が映る）。結果：e2e 168/168・スマホ 156/156・単体 339。

## 段3：通しの確認・記録・公開（PLAN_R11 段4 も含む） — Sonnet 5.5・medium

1. qabot：`node tools/qabot.cjs flow pc1280,pc1920` と `node tools/qabot.cjs flow p7land,p7port,se`（**ほかの e2e と同時に走らせない**：同時だとブラウザが落ちて全部失敗に見える）。
2. **qabot の p7port で「操業開始」（`#btnOp`）のタップが 6 秒で時間切れになる**（2026-12-03 の単独の再実行：p7port・SE とも 50/58、操業を始める8つ全部（根魚釣り・ジギング・落とし込み・一本釣り・泳がせ・曳縄・延縄・イカ）。p7land は 58/58。縦持ちだけなので、PLAN_R11 段1b の2行の操作盤のあとから起きている見込み）。画面写真では［操業開始］は画面の一番下に見えている。原因を調べる：その時点で `#btnOp` の真ん中の `document.elementFromPoint` が何か（何かが上に重なっている／ボタンが動いている）を出す。ゲーム側の不具合なら直し、ボットの押し方の問題ならボットを直す。2回試して分からなければ、未決事項に書いて止まる。
3. `docs/DECISIONS.md`（C298〜：決定1〜3）・`docs/STATUS.md`・`docs/VALIDATION.md` を書く。PLAN_R11 の段4 は「PLAN_R12 段3 で済ませた」と書く。
4. `npm run build:page` のあと、公開ページ（https://claude.ai/artifact/Lc8UNWGpvdxYXdQuThEnwJ）を `dist/ryoshi-game.html` で更新する。
5. 日報メモはユーザーが「日報メモ」と送ったときだけ。

## 段と担当

| 段 | 内容 | モデル | 考える深さ |
| --- | --- | --- | --- |
| 1 | 配置の純関数（fillSteps・unfillLayout・loadBoat・saveLayout）とテスト | Sonnet 5.5 | medium |
| 2 | 画面（海の様子の窓をなくす・船の印と背景のドラッグ・編集は見えている大きさ・上の帯とチップ）と e2e | Sonnet 5.5 | high |
| 3 | 通しの確認（qabot の p7port の時間切れの原因も）・記録・公開 | Sonnet 5.5 | medium |

## 未決事項

（なし）

## 実施の記録

- 段1・段2・段3 を 2026-12-03 に実施（Opus 5.5 で続けて実施）。段2の変更点は段2の「実施メモ」、段3で見つかった不具合（「魚探を開く」が窓に隠れる・qabot の縦持ちの速力）は DECISIONS C301。

