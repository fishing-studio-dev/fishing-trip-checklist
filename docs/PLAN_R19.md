# PLAN_R19：1日を約20分に・スマホの釣果表示と配置変更・メタハラ集魚灯

## ユーザーの要望（2026-12-07）

- スマホで遊ぶと操業中が長い。特に和船は移動が少なく、1日のほとんどが操業になるので時間がかかる。**1日のプレイ時間は 20 分前後を目安**にする。
- スマホの初期配置で落とし込みをすると、**何が釣れたかが見えない**。
- 配置変更ボタンを押すと、**下に出る配置変更の帯が邪魔**で、区画の大きさを変えられない。
- **集魚灯にメタルハライドランプを追加**する。金額などは任せる。
- 記録：`docs/DECISIONS.md` C405〜C408。

## 役割

- 段1〜段3 は Sonnet（thinking medium）が 1 段ずつ、書いてあるとおりに行う。段が終わるたびに `npm run lint`・`npm test` を通してコミット・プッシュする（段2・段3 は UI を変えるので `npm run e2e` と `npm run build:page && node tests/e2e/mobile.cjs` も）。
- メタハラ灯の**絵**（`ui/boat2d.js`・`ui/scene2d.js` の `lights_mh1` の分と `docs/plan_r18/dev.html` の `lamp=mh`）は計画役が書いてコミット済み（C395）。Sonnet は中身を変えない（lint の直しを除く）。
- 決めていないことに出会ったら、この文書の最後の「未決事項」に書いてコミットし、止まる。

---

## 段1（Sonnet・medium）：時間の速さ（1日を約20分に）と、実際にかかった時間の表示

### 今の数（調べた結果）

- `TIME.SCALE`（ゲーム秒／実秒）は `{ sail: 6, operate: 15, auto: 18 }`、これに速さの段 ×1/×2/×4（既定 ×2）を掛ける。
- 昼の漁は日の出の1時間前から最長 14:00 まで（約 8.7〜9 時間）、夜のイカは約 8.3 時間。
- 既定 ×2 で、和船で 3 時間走って 6 時間流す日は 3h/12 + 6h/30 = 15 + 12 = **約 27〜30 分**。

### 新しい数

`SCALE: { sail: 8, operate: 22, troll: 15, auto: 24 }`（×2 で 走る 16 倍・流す 44 倍・曳く 30 倍・自動航行 48 倍）。

既定 ×2 での見込み：

| 1日の中身 | 今 | 新 |
|---|---|---|
| 和船：走る 3h・流す 6h | 約 27 分 | 約 19.5 分 |
| 和船：走る 2h・曳縄 7h | 約 24 分 | 約 18 分（曳縄は今のまま） |
| 中型：自動航行 4h・流す 5h | 約 20 分 | 約 15 分 |
| 夜のイカ：走る 1h・流す 7h | 約 19 分 | 約 14 分 |

- 曳縄と延縄の投縄は船が走りながら漁をするので、速くすると見ていられない（C325 で PACE 4 をやめた理由）。そこで 'troll' を分けて今の 15 のまま残す。
- 流す漁（一本釣り・落とし込み・泳がせ・根魚・ジギング・イカ）は船がほとんど動かないので 22 にしても見え方は変わらない。
- 結果は経過したゲーム時間だけで決まる（固定ステップ）ので、漁の結果は変わらない。

### 変更

1. `game/src/core/data.js` の `TIME`：
   ```js
     // game seconds per real second, by situation. Changing scale never changes
     // results for the same elapsed game time (fixed-step simulation).
     // PLAN_R19 段1（C405）: a day at ×2 is about 20 minutes. 'troll' = trolling and laying a longline (the boat is under way while
     // fishing, so it keeps the old pace: faster was too quick to watch, C325); drifting methods run faster (the boat hardly moves).
     SCALE: { sail: 8, operate: 22, troll: 15, auto: 24 },
   ```
   （`SCALE:` の行とその上のコメント 2 行を置き換える。`USER_MULT`・`DEFAULT_MULT_IDX` は変えない。）
2. `game/src/ui/main.js` のループ（`const sit = v.autopilot ? 'auto' : isOperating(v) ? 'operate' : 'sail';` の行）を置き換える：
   ```js
      const sit = v.autopilot ? 'auto' : isTrolling(v) || (isLonglining(v) && v.op.kind === 'set') ? 'troll' : isOperating(v) ? 'operate' : 'sail';
   ```
   （`isTrolling`・`isLonglining` は main.js で import 済み。延縄の揚げ縄は自動航行なので 'auto'。）
3. 実際にかかった時間を測る（UI だけ。シミュレーションには触らない）：
   - `enterSea(v)` の中、`app.lastFeed = '';` の次に：
     ```js
       app.seaRealS = 0; // real seconds spent at sea, unpaused (PLAN_R19 段1: to check the ~20 min day)
       app.seaFromT = v.world.time;
     ```
     （途中から再開した航海は、再開してからの分になる。）
   - ループの `if (!app.paused && $('modal').hidden) {` の中の先頭に `app.seaRealS += realDt;` を足す。
   - 同じブロックの `advanceVoyage` の前に `const t0 = v.world.time;`、`app.carry = Math.min(...)` の行の次に：
     ```js
        if (realDt > 0) app.clockRate = (app.clockRate || 0) * 0.95 + ((v.world.time - t0) / realDt) * 0.05;
        app.clockTarget = scale;
     ```
   - `arriveAndSettle()` の `app.summary = summarizeVoyage(app.voyage);` の前に：
     ```js
       app.seaPlay = { realMin: Math.round((app.seaRealS || 0) / 60), fromT: app.seaFromT != null ? app.seaFromT : null, toT: app.voyage.world.time };
     ```
   - `game/src/ui/screens.js` の `receiptScreen` の「この航海の操業」の note（`航行 …km・操業 …分`）の後ろに、`app.seaPlay` があるとき：
     `・遊んだ時間 約${app.seaPlay.realMin}分（ゲームの ${fmtClock(fromT)}〜${fmtClockNight(toT)}）`。`fromT` が null のときは括弧を出さない。（`fmtClock`・`fmtClockNight` は screens.js で import 済み。）
   - 計器の性能表示（`perfSample` の `$('perfBox').textContent = …` の最初の行の末尾）に `  時計×${(app.clockRate || 0).toFixed(0)}（予定×${app.clockTarget || 0}）` を足す。
4. テスト：`game/tests/pace.test.js`（新）
   - `TIME.SCALE` に `sail`・`operate`・`troll`・`auto` があり、どれも正の数。
   - 既定の速さ（`TIME.USER_MULT[TIME.DEFAULT_MULT_IDX]`）で、和船の「走る 3h・流す 6h」の日が 17〜23 分：`(3*3600/(SCALE.sail*m) + 6*3600/(SCALE.operate*m)) / 60`。
   - 同じく「走る 2h・曳縄 7h」が 15〜23 分、「自動航行 4h・流す 5h」が 12〜23 分。
   - `TIME.SCALE.troll <= 15`（曳縄の見え方を速くしない、C325）。
5. 記録：`docs/STATUS.md`・`docs/VALIDATION.md`（新しい倍率と見込みの表、テスト数）。

### 確認（Sonnet が行う）

- `npm run lint`・`npm test` が通る。
- `npm run e2e` が通る（時間の速さが変わるので、e2e の待ち時間で落ちる所がないか）。落ちたら、待ち時間を延ばすのではなく、何を待っているかを書いて「未決事項」に残す。

---

## 段2（Sonnet・medium）：スマホで釣れた魚が見える・配置変更の帯が邪魔をしない

### 原因（調べた結果）

- 釣果：縦持ちの操業の窓は中身が入りきらないと畳み（f1〜f7）、**f3 で「取り込み」の行（`.feed`）、f5 で最近の 3 尾（`.op-catches`）が消える**。初期配置の iPhone 13 では f5 以上になり、何が釣れたかの行が両方消える（数「この流し 0」だけ残る）。
- 配置変更：`tests/e2e/out/mobile/iPhone-13-7-layout-edit.png` のとおり、(1) 下の帯（2 行の説明＋ボタンで約 150px）が下の区画と操作盤を覆い、(2) はじめての航海の案内（`#guide`）と通知（`.toast`、`z-index: 30`）が区画と仕切りの上に残る。横持ちでは通知が真ん中の仕切りの上に出る。仕切りのつかむ所は 24px で、指には細い。

### 変更

1. 操業の窓に、畳んでも消えない「釣果の 1 行」を出す（流す漁の窓だけ。曳縄・延縄の窓は今のまま）。
   - `game/src/ui/main.js`、`lastCatches(v)` の次に：
     ```js
     /** 釣果の1行（PLAN_R19 段2）: the last landing and this drift's count by species — never folded away, so a phone always shows it. */
     function catchLine(op) {
       const last = app.lastFeed ? app.lastFeed.replace(' 取り込み：', ' ') : '';
       const by = Object.entries(op.landedBy || {}).map(([sp, c]) => `${SPECIES[sp].name}${c.s + c.m + c.l}`).join('・');
       if (!last && !by) return '<div class="op-catch1 none">まだ釣れていません</div>';
       const fresh = app.feedAt && performance.now() - app.feedAt < 2500;
       return `<div class="op-catch1${fresh ? ' new' : ''}">${last ? `<b>${S.esc(last)}</b>` : ''}${by ? `<span>この流し ${S.esc(by)}</span>` : ''}</div>`;
     }
     ```
   - 流す漁の窓（`} else if (isOperating(v)) {` の枝）の `dyn.innerHTML`：
     - `${op.lines.map((l, i) => stepRow(…)).join('')}` の行の直後に `${catchLine(op)}` を入れる。
     - その枝の最後の `<div class="feed">${S.esc(app.lastFeed)}</div>` を消す（同じことを `catchLine` が出す）。
   - `consumeEvents` の `app.lastFeed = …` の次の行に `app.feedAt = performance.now();`。`enterSea` の `app.lastFeed = '';` の次に `app.feedAt = 0;`。
   - `game/styles.css`、`.hud-op.f5 …` の行の次に：
     ```css
     .hud-op .op-catch1 { margin: 3px 0; padding: 3px 7px; border-radius: 6px; background: rgba(143, 220, 138, .13); color: var(--good); font-size: 12px; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
     .hud-op .op-catch1 b { color: var(--ink); font-weight: 700; margin-right: 8px; }
     .hud-op .op-catch1.none { background: none; color: var(--sub); }
     .hud-op .op-catch1.new { animation: catchFlash 1.2s ease-out; }
     @keyframes catchFlash { 0% { background: rgba(143, 220, 138, .55); } 100% { background: rgba(143, 220, 138, .13); } }
     ```
     畳み（f1〜f7）のどの規則にも `.op-catch1` を入れない。
2. 配置変更（スマホ）の帯を上に小さく出し、上に重なる物を消す。
   - `startPhoneEdit` の `$('hud').classList.add('phone-editing');` の次に `document.body.classList.add('phone-edit-on');`。`endPhoneEdit` の `$('hud').classList.remove('phone-editing');` の次に `document.body.classList.remove('phone-edit-on');`。
   - 帯の説明の文を `区画の選択で入れ替え・仕切りをドラッグ。海は止まっています。` から `仕切りをドラッグ／区画の名前で入れ替え（海は止まっています）` に変える。
   - `drawPhoneEdit` の仕切りのつかむ所を 24px から 36px に：`top:${d.pos - 18}px;…;height:36px` と `left:${d.pos - 18}px;…;width:36px`（2 か所）。
   - `game/styles.css`：`.edit-bar.phone { … }` と `.edit-bar.phone .note { … }` の 2 行（786〜787 行）を次に置き換える：
     ```css
     .edit-bar.phone { left: 4px; right: 4px; top: calc(4px + env(safe-area-inset-top, 0px)); bottom: auto; width: auto; max-width: none; margin: 0; transform: none; padding: 4px 6px; gap: 6px; flex-wrap: nowrap; } /* (PLAN_R19 段2: at the top, over the status chips, one line — the slots and their dividers stay clear) */
     .edit-bar.phone b { white-space: nowrap; font-size: 13px; }
     .edit-bar.phone .note { flex: 1 1 auto; min-width: 0; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
     .edit-bar.phone .btn { white-space: nowrap; min-height: 32px; padding: 4px 9px; }
     #hud.phone-editing #guide, #hud.phone-editing #msgs { display: none; } /* (the guide and the messages sat over the slots) */
     body.phone-edit-on .toast { display: none; }
     ```
3. テスト（`game/tests/e2e/mobile.cjs`）：
   - 縦持ちの操業中の確かめ（`pf.port` のところ）に 1 つ足す：`#opPanel .op-catch1` があり、表示されていて（`offsetParent !== null`）、その四角が `#opPanel` の四角の中にある。名前「縦持ちの操業中も、釣果の1行が操業の窓に見えている」。
   - 配置変更を開いた直後（`check(… 配置を変える（スマホ）：海が止まり…)` の次）に 2 つ足す：
     - 「配置変更中は案内と通知が隠れる」：`#guide` があればその `getComputedStyle(...).display === 'none'`、`.toast` があればその display が `none`。
     - 「仕切りのつかむ所の上に何も重ならない」：各 `.slot-div` の中心で `document.elementFromPoint(cx, cy)` を取り、`closest('.slot-div')` がその仕切り自身であること（全部）。
4. 記録：`docs/STATUS.md`・`docs/VALIDATION.md`。

### 確認（Sonnet が行う）

- `npm run lint`・`npm test`・`npm run e2e`・`npm run build:page && node tests/e2e/mobile.cjs` が通る。
- `tests/e2e/out/mobile/iPhone-13-7-layout-edit.png` と、縦持ちの操業中の画像を見て、帯が上の 1 行になり、区画の上に案内・通知がないこと、操業の窓に釣果の 1 行があることを確かめる。

---

## 段3（Sonnet・medium）：メタハラ集魚灯（MH-4）

### 試算（計画役、`game/tools/econbot.mjs` の `ika` に `ECON_IKA_OFF`（群れの中心から東へ何 m 離して止めるか）を足して測った。seed 77、20・26・32・38 日目の夜。中型は 20・38 日目に操業できる群れが範囲になかったので 26・32 日目の 2 夜の平均）

| 船 | 止めた所 | 灯の強さ・届く範囲 | 寄せた数 | 釣れた数 | 差引 |
|---|---|---|---|---|---|
| 和船 | 群れの真ん中 | LED（1・250m） | 1,839 | 478 杯 | 150,851 |
| 和船 | 500m 外す | LED | 929 | 457 杯 | 144,206 |
| 和船 | 500m 外す | 1.8・350m | 2,189 | 480 杯 | 150,459 |
| 中型（電動2・自動釣り機2） | 群れの真ん中 | LED | 3,651 | 1,258 杯 | （売上 約40.7万） |
| 中型 | 500m 外す | LED | 2,144 | 940 杯 | （売上 約30.1万） |
| 中型 | 500m 外す | 1.8・350m | 4,575 | 1,265 杯 | （売上 約40.6万） |

- 釣れる数は**魚倉で頭打ち**になる（和船 120kg ≒ 480 杯、中型 320kg ≒ 1,260 杯）。寄せた数は釣れる数よりずっと多い。
- 強い灯が効くのは**群れの真ん中を外したとき**（中型で 500m 外すと 1 晩平均 +325 杯 ≒ 売上 +10 万。32 日目は LED 618 杯 → 1,261 杯）。和船では差が小さい。
- 決めた数：**明るさ 1.8・届く範囲 380m・点けている間 1 時間 1,000・値段 150,000**。中型で群れを外した夜に 1 晩 +10 万前後、発電の燃料は 1 晩 7〜8 時間で 7,000〜8,000。和船には割に合わないことが多い（ガイドにそう書く）。寄るのが早いので魚倉が早く満杯になり、早く帰れる（遊ぶ時間も短くなる）。

### 変更

1. `game/src/core/data.js`
   - `lights_ld1.lights` を `{ power: 1, reach: 250, fuelPerHour: 0 }` にする。
   - `lights_ld1` の次に足す：
     ```js
       // メタハラ集魚灯（PLAN_R19 段3・C408）: metal-halide bulbs hung in a row from a wire over the boat — brighter and further-reaching
       // than the LED lamp (squid come in from further away and sooner), but the generator runs while it is lit: fuel for every hour.
       lights_mh1: {
         id: 'lights_mh1',
         type: 'lights',
         mount: 'lights',
         name: 'メタハラ集魚灯 MH-4',
         price: 150000,
         desc: '船の上に張った線から、かさ付きのメタルハライド電球を並べて下げる集魚灯。LED集魚灯 LD-1 より明るく、光の届く範囲が広い（まわりのイカが遠くから早く寄る）。点けている間は発電機を回すので、1時間ごとに燃料代がかかる。「夕方から出る（イカ釣り）」を選べるのは LD-1 と同じ。',
         lights: { power: 1.8, reach: 380, fuelPerHour: 1000 },
       },
     ```
   - `GUIDES` の `lights_ld1` の次に足す：
     ```js
       lights_mh1: {
         changes: [
           'LD-1 と同じく、港で「夕方から出る（イカ釣り）」を選べ、漁法に「イカ釣り」が加わる。',
           '灯の明るさが LD-1 の1.8倍、届く範囲が約250m → 約380m（群れの広がりに足す）。群れの真ん中から外れていても、イカが寄ってくる。',
           '暗くなってから操業している間、1時間ごとに燃料代（ふつうで1,000）がかかる。精算に「集魚灯の発電」として出る。',
         ],
         inPlay: [
           '寄るのが早いので、魚倉が先に満杯になりやすい。満杯になったら早めに帰港できる。',
           '和船は魚倉が小さく（120kg・イカ約480杯）、LD-1 でも満杯になる夜が多い。差が出るのは中型漁船（320kg）で、群れの真ん中を外したとき。',
         ],
         note: 'まだ明るいうちは効かない（日没後に効く）のは LD-1 と同じ。',
       },
     ```
   - `METHODS.ika.gatherReach` のコメントを `// m added to a school's spread: how far the light reaches (when the lamp gives no reach)` にする（数は 250 のまま）。
2. `game/src/core/voyage.js`
   - `gatherSquid`：`const reach = s.sigmaH + m.gatherReach;` を `const reach = s.sigmaH + ((v.equip.lights && v.equip.lights.reach) || m.gatherReach);` に。`if (dark <= 0 || power <= 0) return;` の次の行に `v.lightsLitS = (v.lightsLitS || 0) + 10; // (called every 10 game s while the squid op runs: the lamp's lit time, for its fuel)`。
   - `summarizeVoyage` の返す物に 2 つ足す（`night:` の次）：
     ```js
         lightsLitS: Math.round(v.lightsLitS || 0),
         lightsFuelPerHour: (v.equip.lights && v.equip.lights.fuelPerHour) || 0,
     ```
3. `game/src/core/market.js` の `costsOf(profile, fuelPerKm)` を `costsOf(profile, fuelPerKm, lampPerHour = 0)` にし、返す物に `lampPerHour: Math.round(lampPerHour * k)` を足す。
4. `game/src/core/economy.js` の `settleVoyage`：
   - `const costs = costsOf(p, summary.fuelPerKm || ECONOMY.fuelPerKm, summary.lightsFuelPerHour || 0);`
   - `const jigs = …;` の次に `const lights = Math.round(((summary.lightsLitS || 0) / 3600) * costs.lampPerHour);`
   - `costTotal = costs.base + fuel + crew + jigs + lights;`
   - 帳簿の `costs: { base: costs.base, fuel, crew, jigs, total: costTotal }` を `costs: { base: costs.base, fuel, crew, jigs, lights, total: costTotal }` に。
   - 精算書の `costs: { … jigsLost: …, total: … }` に `lights, litH: Math.round((summary.lightsLitS || 0) / 360) / 10,` を足す（`jigsLost` の次）。
   - セーブの形は変わらない（足した項目は無くても読める）。`SAVE_SCHEMA` は上げない。
5. `game/src/ui/screens.js`
   - 精算書（`receiptScreen`）の失くしたジグの行の前に：`${r.costs.lights ? `<dt>集魚灯の発電（${r.costs.litH}時間）</dt><dd>−${money(r.costs.lights)}</dd>` : ''}`。
   - 収支の表（1288 行の `money(l.costs.fuel)`）を `money(l.costs.fuel + (l.costs.lights || 0))` にする（燃料の列に発電の分も入れる）。
6. `game/src/ui/main.js` の `scene.render({ … })`、`trollId:` の行の次に：
   ```js
        lightsId: atSea ? v.equip.lightsId : Object.values(slots).map((x) => x && x.itemId).find((id) => id && EQUIPMENT[id].type === 'lights') || null,
   ```
   （絵の `lights_mh1` の分は `boat2d.js`・`scene2d.js` に計画役が書いてある。）
7. `game/src/ui/manual.js` のイカ釣りの章の 2 つ目の配列（コツ）の最後に 1 文足す：`'集魚灯は2種類。LED集魚灯 LD-1 は燃料が要らない。メタハラ集魚灯 MH-4 は明るく遠くまで届くが、点けている間は1時間ごとに燃料代がかかる（魚倉の大きい中型漁船向き）。'`
8. テスト：`game/tests/lights.test.js`（新）。`tests/ika.test.js` の `voyage()` と同じ作り（灯の品だけ引数で変える：`lightsId = 'lights_ld1'`）。
   - 「the metal-halide lamp draws more squid than the LED lamp from the same sea」：群れ `squid({ a: { x: 1400, y: 2150 } })`（船から 350m）、船は (1400, 1800)、18:00 から操業を始めて 2 時間。`gathered` が MH > LED × 1.5。両方とも海の中＋魚倉の数が最初と同じ（何も作らない）。
   - 「the lamp's lit time is counted only after dark and charged at settlement」：MH で 13:00 に 30 分 → `v.lightsLitS === 0`。MH で 19:00 から 1 時間 → `v.lightsLitS` が 3,500〜3,700。止めて `returnToPort` して docked まで進め、`settleVoyage(dep, summarizeVoyage(v))` の `receipt.costs.lights` が `Math.round(v.lightsLitS / 3600 * 1000)`（ふつう）に等しく、`receipt.costs.total` に入っている。LED の同じ航海では `receipt.costs.lights === 0`。
   - 「lamp data」：`EQUIPMENT.lights_mh1` の type・mount が 'lights'、price が LD-1 より高い、`lights.power > 1`、`lights.reach > EQUIPMENT.lights_ld1.lights.reach`、`fuelPerHour > 0`。`GUIDES.lights_mh1` がある。
   - 港の装備の店の e2e は足さない（品の一覧は `EQUIPMENT` から作られるので、MH-4 も出る）。
9. 記録：`docs/STATUS.md`・`docs/VALIDATION.md`（試算の表、テスト数）。

### 確認（Sonnet が行う）

- `npm run lint`・`npm test`・`npm run e2e`・`npm run build:page && node tests/e2e/mobile.cjs` が通る。
- `node tools/econbot.mjs` が今までどおり動く（econbot に手を入れた所は `ECON_IKA_OFF` と `gathered` だけ）。

---

## 段2b（Sonnet・medium）：段2 の未決事項への決定（計画役、2026-12-07）

1. **操業の窓が収まらない → 畳みを 1 段足す（f8）**。f8 では大きい数字の列（`.op-big`）を消し、代わりに釣果の1行の末尾に魚倉を出す。
   - `foldOpPanel()` の `7` を 3 か所とも `8` にする（`for (let i = 1; i <= 8; i++)`、`while (lvl < 8 && …)`）。
   - `catchLine(op)` を `catchLine(v, op)` にし（呼ぶ所も `catchLine(v, op)`）、どの場合も最後に `<span class="c1-hold">魚倉 ${v.hold.kg.toFixed(0)}/${v.capacityKg}kg</span>` を付ける（「まだ釣れていません」の行にも）。
   - `game/styles.css`（`.op-catch1` の規則の次）：
     ```css
     .hud-op .op-catch1 .c1-hold { display: none; margin-left: 8px; color: var(--sub); }
     .hud-op.f8 .op-big { display: none; }
     .hud-op.f8 .op-catch1 .c1-hold { display: inline; }
     .hud-op.f8 .op-catch1 { margin: 2px 0; padding: 2px 6px; }
     ```
   - `tests/e2e/mobile.cjs` の縦持ちの確かめ「操業の窓に高さがある（…畳み${pf.vh >= 800 ? 5 : 7}以下）」の 7 を 8 にする（名前の中と条件の両方。800px 以上の 5 は変えない）。
   - f8 の窓に魚倉が出ていることを確かめる 1 件を足す：窓の `dataset.fold === '8'` のときだけ、`.op-catch1 .c1-hold` が見えている（`offsetParent !== null`）。fold が 8 でない機種では確かめを通す（`true`）。
2. **横持ちで帯が区画を覆う → 横持ち（`landInst`）では帯を右の列（速さのレバーの所）に縦に出す**。レバーは配置変更中は使わない。
   - `startPhoneEdit(kind)` で、`kind === 'landInst'` のとき `bar.className = 'edit-bar phone land'`。
   - `drawPhoneEdit()` の最後（`layer.innerHTML = html;` の後）に：横持ちで帯があるとき、区画の右端の最大値 `r`（`layer.querySelectorAll('.slot-edit')` の `getBoundingClientRect().right` の最大）を取り、`bar.style.left = `${Math.round(r + 6)}px``。
   - `game/styles.css`（`.edit-bar.phone .btn` の行の次）：
     ```css
     .edit-bar.phone.land { right: calc(4px + env(safe-area-inset-right, 0px)); width: auto; top: calc(4px + env(safe-area-inset-top, 0px)); bottom: 4px; flex-direction: column; align-items: stretch; justify-content: flex-start; padding: 6px; gap: 6px; overflow-y: auto; }
     .edit-bar.phone.land .note { flex: 0 0 auto; white-space: normal; font-size: 10px; line-height: 1.3; }
     .edit-bar.phone.land .btn { width: 100%; min-height: 34px; padding: 4px 6px; }
     ```
   - `tests/e2e/mobile.cjs`、配置変更を開いた直後の確かめに 1 件足す：「配置変更の帯が区画に重ならない」— `#editBar` の四角と、どの `.slot-edit` の四角も 2px より多く重ならない（縦・横とも）。
3. **案内の高さを控える直し（`phoneEdit.gdH`）は認める**。計画の一部とする。

この段のあと、段3 に進む。

## 段2c（Sonnet・medium）：畳みの順番を直す（計画役が確かめた、2026-12-07）

段2b のあと、iPhone 13 縦持ちの操業の窓は下に約 60px の空きがあるのに、大きい数字の見出し（この流し・ペース・魚倉）と単位まで消えていた（数字が「0 0.0 0」だけ）。f6 では 3px だけはみ出し、f7 で棚の列を詰めると一気に 30px 空くため。棚の列を詰めるのを先にし、単位は消さない。計画役が注入した CSS で測った（`scrollHeight/clientHeight`）：

| 機種 | 今 | 直したあと |
|---|---|---|
| iPhone 13 縦 | f7（見出し・単位・流され方なし） | **f5**（見出し・単位・流され方あり） |
| iPhone SE 縦 | f8（数字の列なし） | f7（数字と単位あり、見出しなし） |
| iPhone 13 横 | f8 | f8（変わらない） |
| Pixel 7 | f1 | f1 |

### 変更（`game/styles.css` だけ＋テスト）

1. `.hud-op.f7 #tanaBox …` の 4 行（`#tanaBox`・`.tana-row`・`.tana-k`・`.tana-v`）の `.hud-op.f7` を `.hud-op.f4` に変える。その上のコメントは `/* f4: the 棚 row is never folded away (it is an operation), only put on one line: the mode buttons, then −1/+1, the value shortened */` にし、`/* (f4 used to hide the 棚 row; …) */` の行は消す。
2. `.hud-op.f6 .op-head, .hud-op.f6 .op-big .k, .hud-op.f6 .op-big small { display: none; }` から `, .hud-op.f6 .op-big small` を除く（単位は残す）。
3. 足す：
   ```css
   .hud-op.f5 .op-big { margin: 3px 0; }
   .hud-op.f6 .op-big b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
   ```
4. `tests/e2e/mobile.cjs`、縦持ちの操業中の確かめに 1 件足す：「縦持ち（高さ 800px 以上）の操業中は大きい数字の見出し（この流し・ペース・魚倉）が見える」— `innerHeight >= 800` のときだけ、`#opPanel .op-big .k` が 3 つとも見えている（`offsetParent !== null`）。800px 未満は通す。
5. 記録：`docs/DECISIONS.md` に C409 は計画役が書いた。`docs/STATUS.md`・`docs/VALIDATION.md`（上の表）。

## 未決事項

（なし）

### 決定済み（段2b）

- 操業の窓の畳みは f8 を足して解決（大きい数字を消し、釣果の1行に魚倉を出す）。横持ちの配置変更の帯は右の列に縦に出す。案内の高さを控える直し（`phoneEdit.gdH`）は計画の一部。実装済み、スマホ 174/174。
