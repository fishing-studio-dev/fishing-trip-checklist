# PLAN_R20：釣れすぎを的を絞って直す・船と装備と経費の値段・和船で行ける当たり場

## ユーザーの要望（2026-12-08〜09）

- イカ釣り・アジ釣りで、中型船でも魚倉が簡単に満杯になる。仕様としてどうか。
- 調べ直した結果（`docs/REVIEW_R20.md`）を見て：「その方針で、(a) の目安で」。
  - 漁獲は**目立って多すぎる所だけ**直す（イカ・和船の延縄・中型の一本釣り）。測った結果、延縄は変えない（C411）。
  - お金は**船・装備の値段と経費**の側で直す。魚の値段は変えない。
  - 目安 (a)：**ふつうの人（自動の漁師の半分）が中古の中型船を買うのが 20 日目ごろ、全部そろうのが 1 年目の終わり（60 日目）ごろ**。
- 和船で行ける所によく釣れる場所があまりなく、中型船になる前に飽きるかもしれない。**和船の区域に、もっと良い漁場を増やす**。
- 記録：`docs/DECISIONS.md` C410〜C413。

## 役割

- 段1〜段3 は Sonnet（thinking medium）が 1 段ずつ、書いてあるとおりに行う。段が終わるたびに `npm run lint`・`npm test` を通してコミット・プッシュする。段2・段3 は画面の文も変えるので `npm run e2e` も通す。
- 数は計画役が `tools/econbot.mjs`（自動の漁師）と `tools/econplan.mjs` の考え方で測って決めた。Sonnet は数を変えない。テストが数のせいで落ちるときは、テストの目安を変えずに「未決事項」に書いて止まる。
- 決めていないことに出会ったら、この文書の最後の「未決事項」に書いてコミットし、止まる。

---

## 段1（Sonnet・medium）：釣れすぎの 3 か所を直す

### 試算（計画役、`tools/econone.mjs` の `econRows`、seed 77、Lv1、10・40・…・340 日目の 12 日。中型は甲板員 1 人・電動リール 2 台。「満杯」は魚倉の 95% 以上）

| 漁 | 船 | 今：平均の埋まり／満杯／売上 | 試した数 | 新：平均の埋まり／満杯／売上 |
|---|---|---|---|---|
| イカ | 和船（LED） | 100%／12 日中 12／154,302 | 当たり 0.015・寄り 0.00003 | 87%／4／134,660 |
| | | | 当たり 0.01・寄り 0.00002 | 63%／0／98,547 |
| | | | **当たり 0.008・寄り 0.000015** | **49%／0／76,415** |
| | 和船（メタハラ） | — | 同上 | **56%／0／86,441** |
| | 中型（LED） | 66%／8／267,280 | 同上 | **28%／0／111,785**（群れが範囲にない 4 夜を除くと 38%） |
| 一本釣り | 中型 | 60%／5／99,877 | 当たり 0.05・効き 1.5 乗 | 46%／3／76,668 |
| | | | **当たり 0.067・効き 2 乗** | **45%／3／75,010** |
| | 和船 | 60%／3／37,211 | 同上 | **51%／3／31,284** |
| 延縄 | 和船 | 87%／9／70,302 | 当たり 0.0001 | 81%／8／65,402 |
| | | | 当たり 0.00006 | 68%／5／53,889 |
| | 中型 | 40%／1／87,935 | 当たり 0.00006 | 17%／0／36,740 |

読み取り：

- **イカ**：当たり 0.035→0.008、寄り 0.00006→0.000015 で、和船のふつうの夜は魚倉の 3〜7 割（平均 49%、満杯なし）。メタハラ灯で 56%。中型は 28〜56%。ねらいどおり。
- **一本釣り**：`actPow: 2`（いい時合ほど強く効く）にして当たりを 0.1→0.067 にすると、**いちばん食う時（活性 1.5）の当たりは今と同じ**（0.067 × 1.5² ＝ 0.151、今 0.1 × 1.5 ＝ 0.15）。活性 0.6 のふつうの時間は今の 4 割（0.024、今 0.06）。中型のふつうの日は 95%→26%・63%→30%・100%→43% に下がり、良い日（10・70・220 日目）は今のまま満杯。和船は 60%→51% と少しだけ下がる（段2 の当たり日で埋め合わせる）。
- **延縄は変えない**：和船の満杯は魚倉が 120kg と小さいせいで、当たりを下げても和船は 68%（5 日満杯）までしか下がらないのに、中型は 40%→17% と半分以下になる。中型の延縄はもともと強くない。満杯の多さは「小さい船の延縄は魚倉ですぐ頭打ち」という現実どおりの姿として残す（C411）。

### 変更

1. `game/src/core/data.js` の `METHODS.ika`：
   - `biteRateMax: 0.035,` → `biteRateMax: 0.008, // PLAN_R20 段1（C410）: a usual night fills a small boat's hold 3–7 tenths (was 0.035: full every night)`
   - `gatherRate: 0.00006, ...` → `gatherRate: 0.000015, // squid drawn in per squid in the area per second under full darkness (PLAN_R20 段1, was 0.00006)`
2. `game/src/core/data.js` の `METHODS.handline`：
   - `biteRateMax: 0.1, ...` → `biteRateMax: 0.067, // bites / s / hook at saturation, × activity^actPow (PLAN_R20 段1, C410: was 0.1 × activity)`
   - その次の行に足す：`actPow: 2, // 時合: at activity 1.5 the bite is as before (0.15); a dull hour (0.6) bites 4 tenths of before`
   - （`METHODS.handline` を元にしている自動釣り機なども同じ式なので、そのまま変わる。それでよい。）
3. `METHODS.longline` は変えない。

### 確認（Sonnet が行う）

1. `game/tests/catch_r20.test.js` を新しく作る：
   - `METHODS.ika.biteRateMax === 0.008`、`METHODS.ika.gatherRate === 0.000015`、`METHODS.handline.biteRateMax === 0.067`、`METHODS.handline.actPow === 2`、`METHODS.longline.biteRateMax === 0.00015`。
   - 一本釣りの当たりの強さ `biteRateMax × act^actPow` が、act 1.5 で 0.15 ± 0.003、act 0.6 で 0.06 × 0.45 以下。
2. 既存テストで、イカ・一本釣りの**釣れた数そのもの**を見ているもの（範囲の下限など）が落ちたら、計画役の試算に合わせて下限だけ下げる（イカは今の 0.45 倍、一本釣りは今の 0.75 倍を目安）。**関係を見ているテスト**（メタハラ灯のほうが LED より多い、時合のほうが多い、など）は**直さずに通ること**。通らなければ「未決事項」に書いて止まる。
3. `node tools/econone.mjs` などの自動の漁師の再測定は不要（計画役が上の表で済ませた）。

---

## 段2（Sonnet・medium）：和船で行ける当たり場（新しい漁場 2 つと「当たり日」）

### ねらい

- 和船の区域（`skiff_1.range.maxY` 9300 まで）には、すでに 黒瀬・西の漁礁・二子瀬・東の砂場・東の深み・烏帽子瀬・松原沖・沖の瀬・灘の曽根・西の大瀬・南西の浅瀬・東の漁礁群 がある。足りないのは**数より「当たった日の大きさ」**。岸寄りの漁場は群れの大きさがふつう（`rich` なし）で、遠い漁場（`rich` 1.5〜2.2）のような「大当たり」の日がない。
- そこで 2 つ足す：
  1. **当たり日**：和船で行ける瀬・漁礁に、**季節ごとに魚が湧く 3 日ほどの「当たり」**を作る。当たりの間は魚が 2.2 倍・大型が少し多く、必ずいる。
  2. **新しい漁場 2 つ**（港から 5〜7km、遠い漁場なみに魚が濃い）：
     - **辰の瀬**（たつのせ、架空）：港の北東約 6.8km。水深約 77m から頂上 約 27m まで立つ大きな瀬。アジ・イサキ・青物・根魚。
     - **沖の大型魚礁**（架空）：港の北約 5.4km。水深 約 82m の砂地に大型の漁礁が 8 基。マダイ・アジ・イサキ・根魚。魚探で 1 基ずつ探す。
- 当たりは**港の噂**で分かる：前の日に当たっていた所を、源さんが「知り合いの話」として朝に教える（観測は前の日、知るのは今朝。前の日の世界から作るので、生きた魚の状態は使わない）。3 日ほど続くので、聞いた翌日に行けば当たることが多い（外れることもある）。

### 変更

1. `game/src/core/data.js`：`SATELLITES` の行の上に足す。
   ```js
   // PLAN_R20 段2（C412）: 当たり日 of the grounds a small boat reaches (仮設定). The days are cut into blocks of `blockDays`; in a season
   // a ground lists in its `hit`, a block is a 当たり with probability p: the ground's fish are k times as many, a few more of them
   // large (bigAdd), and they are always there (an episode that is absent, or the ground's day off, does not apply).
   export const COAST_HIT = { blockDays: 3, p: 0.3, k: 2.2, bigAdd: 0.1 };
   ```
2. `game/src/core/sea.js`
   - `FEATURES` の `matsubara` の行の後に足す：
     ```js
       // PLAN_R20 段2: a big artificial reef group off the port (name and place only; the blocks are STRUCTURES og1..og8)
       okiGyosho: { name: '沖の大型魚礁', x: -400, y: 5200 },
     ```
   - `STRUCTURES` の最後（`cx4` の後）に足す：
     ```js
       // PLAN_R20 段2: 沖の大型魚礁 (big blocks on 80 m sand) and the rocks around 辰の瀬 (appended)
       { id: 'og1', kind: 'gyosho', x: -560, y: 5060, r: 26, h: 12 },
       { id: 'og2', kind: 'gyosho', x: -380, y: 5020, r: 24, h: 11 },
       { id: 'og3', kind: 'gyosho', x: -220, y: 5110, r: 28, h: 13 },
       { id: 'og4', kind: 'gyosho', x: -600, y: 5250, r: 24, h: 10 },
       { id: 'og5', kind: 'gyosho', x: -420, y: 5230, r: 30, h: 14 },
       { id: 'og6', kind: 'gyosho', x: -240, y: 5300, r: 24, h: 11 },
       { id: 'og7', kind: 'gyosho', x: -520, y: 5400, r: 26, h: 12 },
       { id: 'og8', kind: 'gyosho', x: -330, y: 5420, r: 24, h: 10 },
       { id: 'tn1', kind: 'ne', x: 6050, y: 4850, r: 45, h: 14 },
       { id: 'tn2', kind: 'ne', x: 6380, y: 5150, r: 40, h: 12 },
       { id: 'tk1', kind: 'koboreze', x: 5950, y: 5250, r: 30, h: 8 },
       { id: 'tk2', kind: 'koboreze', x: 6450, y: 4800, r: 28, h: 7 },
     ```
   - `BANKS` の最後（`eboshi` の後）に足す：
     ```js
       // PLAN_R20 段2: a tall reef off the north-east of the port, inside the small boat's line (appended)
       { id: 'tatsu', name: '辰の瀬', x: 6200, y: 5000, rx: 300, ry: 220, axisDeg: 40, h: 50 },
     ```
     （`HOLDS` は `BANKS` から自動で `tatsu` ができる。`CHART_LABELS` にも自動で入る。）
   - `CHART_LABELS` の `{ name: '松原沖', ... }` の後に足す：`{ name: '沖の大型魚礁', x: -400, y: 5200 },`
   - `areaNameAt` の `西の漁礁` の行の後に足す：
     ```js
       if (Math.hypot(x - FEATURES.okiGyosho.x, y - FEATURES.okiGyosho.y) < 500) return '沖の大型魚礁';
     ```
3. `game/src/core/season.js`
   - import に `COAST_HIT` を足す（`data.js` から）。
   - `groundSeason` の後に足す：
     ```js
     /**
      * 当たり日（PLAN_R20 段2, C412）: k (COAST_HIT.k) while the ground is in a 当たり, else 1. Only grounds with `hit` (the seasons
      * in which they can have one) — the grounds a small boat reaches. A pure function of seed, day and the ground.
      */
     export function hitOf(seed, d, g) {
       if (!g || !g.hit || !g.hit.includes(calendarOf(d).season)) return 1;
       const block = Math.floor(d / COAST_HIT.blockDays);
       return hashFloat(seed, keyOf(`hit:${g.id}`), block, 881) < COAST_HIT.p ? COAST_HIT.k : 1;
     }
     ```
     （`keyOf` は `groundSeason` より下で定義されているので、`hitOf` は `keyOf` の定義の後、`reefSchool` の前に置く。）
   - 表に足す・書き足す（すべて**最後に追加**か、既存の行に `hit` を足すだけ。並びを変えると他の場所の乱数が変わるので、行の順番は変えない）：

     **HABITATS**（アジ）：既存の行に `hit` を足す
     | id | 足すもの |
     |---|---|
     | `nishigyo_aji` | `hit: ['spring', 'autumn']` |
     | `kurose_aji` | `hit: ['spring', 'autumn']` |
     | `futago_aji` | `hit: ['summer', 'autumn']` |
     | `eboshi_aji` | `hit: ['autumn', 'winter']` |
     | `matsubara_aji` | `hit: ['spring', 'summer']` |

     最後に追加：
     ```js
       // PLAN_R20 段2: the two new grounds a small boat reaches (rich like the far grounds; `hit` = 当たり日)
       { id: 'tatsu_aji', hold: 'tatsu', area: '辰の瀬', x: 6200, y: 5000, drift: [6260, 5080], weight: 1.0, big: 0.4, rich: 1.5, hit: ['spring', 'autumn'], seasons: { spring: 0.8, summer: 0.8, autumn: 1, winter: 0.6 } },
       { id: 'okigyo_aji', area: '沖の大型魚礁', x: -400, y: 5200, drift: [-340, 5260], weight: 0.9, big: 0.3, rich: 1.4, hit: ['summer', 'autumn'], seasons: { spring: 0.7, summer: 1, autumn: 1, winter: 0.6 } },
     ```
     **MADAI_GROUNDS**：既存の行に `hit` を足す：`nishigyo_madai` `['spring']`、`higashisuna_madai` `['spring', 'autumn']`、`matsubara_madai` `['autumn']`、`nada_madai` `['spring']`。最後に追加：
     ```js
       { id: 'okigyo_madai', area: '沖の大型魚礁', x: -400, y: 5200, spread: 400, weight: 0.9, big: 0.3, far: true, hit: ['spring', 'autumn'], seasons: { spring: 1, summer: 0.8, autumn: 1, winter: 0.7 } },
     ```
     **ROCK_GROUNDS**：最後に追加（根魚は居着くので当たりはない）：
     ```js
       { id: 'tatsu_rock', area: '辰の瀬', x: 6200, y: 5000, sigmaH: 110, stock: { kasago: [8, 16], kijihata: [4, 9], oomonhata: [3, 8], ara: [1, 3], kue: [0, 2] } },
       { id: 'okigyo_rock', area: '沖の大型魚礁', x: -400, y: 5200, sigmaH: 200, stock: { kasago: [8, 16], kijihata: [3, 8], oomonhata: [2, 6], ara: [1, 3], kue: [0, 1] } },
     ```
     **BLUE_GROUNDS**：既存の行に `hit` を足す：`kurose_b` `['autumn', 'winter']`、`futago_b` `['autumn']`、`eboshi_b` `['winter']`。最後に追加：
     ```js
       { id: 'tatsu_b', hold: 'tatsu', x: 6200, y: 5000, spread: 200, rich: 1.5, hit: ['autumn', 'winter'], seasons: { spring: 0.9, summer: 0.5, autumn: 1, winter: 1 } },
     ```
     **REEF_BAIT**：配列の最後に `'tatsu'` を足す。

     **ISAKI_GROUNDS**：既存の行に `hit: ['summer']` を足す：`kurose_top`・`futago_top`・`eboshi_top`・`nishigyo_isaki`。最後に追加：
     ```js
       { id: 'tatsu_top', hold: 'tatsu', area: '辰の瀬', x: 6200, y: 5000, spread: 100, weight: 1.1, far: true, hit: ['summer'], seasons: { spring: 0.8, summer: 1, autumn: 0.5, winter: 0.2 } },
       { id: 'okigyo_isaki', area: '沖の大型魚礁', x: -400, y: 5200, spread: 250, weight: 1.0, far: true, hit: ['spring', 'summer'], seasons: { spring: 0.9, summer: 1, autumn: 0.5, winter: 0.2 } },
     ```
     **SQUID_GROUNDS**：既存の行に `hit` を足す：`higashi_fukami` `['summer']`、`matsubara_oki` `['summer', 'winter']`。
   - 当たりを効かせる（`hit` は 1 か `COAST_HIT.k`）：
     - `ajiFromEpisode`：
       ```js
       const ep = ajiEpisode(seed, hi, d);
       const hit = hitOf(seed, d, h);
       const gsk = hit > 1 ? Math.max(1, groundSeason(seed, d, h)) : groundSeason(seed, d, h);
       if ((!ep.present && hit === 1) || gsk <= 0) return [];
       ```
       `n` は `(h.rich || 1)` の後に `* hit` を掛ける。`if (ep.last) n *= 0.45;` は `if (ep.last && hit === 1)` にする。`big` は `h.big + ... + (hit > 1 ? COAST_HIT.bigAdd : 0)` にする（上限 0.6 は今のまま）。
     - `madaiSchools`（乗っ込みでない枝）：`const hit = hitOf(seed, d, g);` を `ep` の後に置き、`gsk` と出る／出ないを上と同じに。`n` に `* hit` を掛け、`if (ep.last)` を `if (ep.last && hit === 1)` に。当たりの日は `s.counts = splitCounts(Math.round(n), Math.min(0.6, (g.big || 0.15) + COAST_HIT.bigAdd), 0.2);`。
     - `blueSchools`（`BLUE_GROUNDS.forEach` の中）：`const hit = hitOf(seed, d, g);` を最初に置き、`gsk <= 0` で返すのは `hit === 1` のときだけ。出る条件を `if (hit === 1 && !(ep && ep.present) && !(bait && ...)) return;` に。`n` に `* hit` を掛ける。
     - `isakiSchools`：`const hit = hitOf(seed, d, g);`。返す条件を `if ((!ep.present && hit === 1) || a < 0.08 || (gsk <= 0 && hit === 1)) return;` に。`n` に `* hit`、`ep.last` の半減は `hit === 1` のときだけ。
     - `squidSchools`：`const hit = hitOf(seed, d, g);`。`if (!ep || !ep.present) return;` を `if ((!ep || !ep.present) && hit === 1) return;` に、`gsk <= 0` で返すのも `hit === 1` のときだけ。量の日替わりの判定（`hashFloat(seed, gi, d, 605) > ...`）は今のまま（季節外れのイカは湧かない）。`n` に `* hit`。
     - `reefSchools` は変えない。
   - 当たりの場所の一覧を出す（噂に使う）。`squidSchools` の後に足す：
     ```js
     /** The grounds that can have a 当たり, with the kind of fish (for the port's rumour, reports.js). */
     export function hitGrounds() {
       return [
         ...HABITATS.filter((g) => g.hit).map((g) => ({ g, kind: 'aji' })),
         ...MADAI_GROUNDS.filter((g) => g.hit).map((g) => ({ g, kind: 'madai' })),
         ...BLUE_GROUNDS.filter((g) => g.hit).map((g) => ({ g, kind: 'blue' })),
         ...ISAKI_GROUNDS.filter((g) => g.hit).map((g) => ({ g, kind: 'isaki' })),
         ...SQUID_GROUNDS.filter((g) => g.hit).map((g) => ({ g, kind: 'squid' })),
       ];
     }
     ```
4. `game/src/core/reports.js`：港の噂（当たり）。
   - import に `hitGrounds, hitOf` を足す（`season.js` から）。
   - `rules` の前に足す：
     ```js
     // PLAN_R20 段2（C412）: 源さんが知り合いから聞いた、前の日の当たり（観測は od の世界、知るのは翌朝）
     const HIT_FISH = {
       aji: { species: ['aji'], methodId: 'handline', unit: '尾', div: 12, lo: 20, hi: 90, t: 8 * 3600 },
       isaki: { species: ['isaki'], methodId: 'handline', unit: '尾', div: 10, lo: 15, hi: 60, t: 8 * 3600 },
       madai: { species: ['madai'], methodId: 'longline', unit: '枚', div: 10, lo: 5, hi: 25, t: 10 * 3600 },
       blue: { species: ['buri', 'hiramasa', 'kanpachi'], methodId: 'oyogase', unit: '本', div: 5, lo: 2, hi: 10, t: 7 * 3600 },
       squid: { species: ['kensaki', 'yari'], methodId: 'ika', unit: '杯', div: 20, lo: 30, hi: 150, t: 22 * 3600 },
     };
     function hitRumor(seed, d) {
       const od = d - 1;
       if (od < 1 || hashFloat(seed, d, 591) > 0.8) return null; // not every morning does he hear one
       const list = hitGrounds().filter(({ g }) => hitOf(seed, od, g) > 1);
       if (!list.length) return null;
       const w = worldFor(seed, od);
       const start = Math.floor(hashFloat(seed, d, 592) * list.length);
       for (let k = 0; k < list.length; k++) {
         const { g, kind } = list[(start + k) % list.length];
         const f = HIT_FISH[kind];
         const s = w.schools.find((x) => x.habitat === g.id && f.species.includes(x.species) && schoolTotal(x) > 0);
         if (!s) continue;
         const pose = schoolPose(s, f.t, w);
         const count = Math.max(f.lo, Math.min(f.hi, Math.round(schoolTotal(s) / f.div)));
         const place = placeLabel(pose.x, pose.y);
         const name = SPECIES[s.species].name;
         return report({
           originId: `O${od}-hit-${g.id}`, speaker: 'gen', kind: 'catch', species: s.species, methodId: f.methodId,
           area: s.area || areaNameAt(pose.x, pose.y), place, spot: roundPt(pose), obsDay: od, obsT: round10min(f.t), count,
           layer: layerText(s, f.t, pose, w), sizeLabel: sizeLabel(s),
           text: `知り合いの船が、昨日${place}で${name}を${count}${f.unit}揚げたそうだ。「湧いとる」と言うとった。`,
           opinion: '当たりは何日か続くことがある。行くなら早いほうがいい。', opinionKind: '見立て',
         });
       }
       return null;
     }
     ```
   - `briefingReports` の `out.push(...rules(seed, d, hadSawara));` の前に足す：
     ```js
       const rumor = hitRumor(seed, d);
       if (rumor) out.push(rumor);
     ```
   （時化の日は今のまま先に返るので噂は出ない。）
5. `game/src/core/knowledge.js` の `GROUNDS`：配列の最後に足す。
   - `handline`：`'辰の瀬', '沖の大型魚礁'`
   - `longline`：`'沖の大型魚礁'`
   - `negyo`：`'辰の瀬', '沖の大型魚礁'`
   - `oyogase`・`jigging`・`otoshikomi`：`'辰の瀬'`
6. `game/src/ui/chart.js` の `FIRST`：`'南西の浅瀬'` の前に `'辰の瀬', '沖の大型魚礁'` を足す。
7. `game/src/ui/manual.js` の「海域と漁場」：
   - 表の `灘の曽根` の行の後に 2 行足す：
     ```html
     <tr><td>辰の瀬</td><td>アジ・ヒラマサ</td><td>イサキ</td><td>アジの大群・ブリ</td><td>ブリ・根の大物</td><td>港の北東約7km。水深80mから27mまで立つ大きな瀬。小型和船で行ける</td></tr>
     <tr><td>沖の大型魚礁</td><td>マダイ・イサキ</td><td>イサキ・アジ</td><td>アジ・マダイ</td><td>カサゴ・アラ</td><td>港の北約5km。水深80mの砂地に大型の漁礁が8基。魚探で1基ずつ探す。小型和船で行ける</td></tr>
     ```
   - 表の後（同じ節の中）に 1 段落足す：
     ```html
     <p><b>当たり日</b>：小型和船で行ける瀬や漁礁には、季節によって魚が湧く日が3日ほど続くことがあります（どこがいつ当たるかは決まっていません）。港で源さんが「知り合いの話」として教えてくれることがあります。聞いたら早めに行くのがコツです。</p>
     ```

### 確認（Sonnet が行う）

`game/tests/coast_hit.test.js` を新しく作る（`coast.test.js` の書き方にならう）：

1. 地形：`depthAt(6200, 5000)` が 22〜32m、`depthAt(6200 + 900, 5000)` が 60m 以上。`areaNameAt(6200, 5000)` が `'辰の瀬'`、`areaNameAt(-400, 5200)` が `'沖の大型魚礁'`。`og1`〜`og8`・`tn1`・`tn2`・`tk1`・`tk2` がすべて陸でなく、y が 9300 以下。
2. `hitOf`：同じ引数で同じ値。`hit` のない場所では常に 1。`hit` の季節の外では 1。seed 77・101・202 で 1〜240 日、`kurose_aji` の当たりの季節の日のうち当たり（k）の割合が 0.2〜0.4。
3. 当たりの効き目：seed 77・101 で 1〜240 日を回し、`tatsu_aji`・`kurose_aji`・`futago_aji`・`okigyo_madai` のそれぞれで、当たりの日（`hitOf > 1`）には必ずその場所の群れがある（`dayPlan(seed, d).schools` に `habitat === id` の群れ。SEASON_SCRIPT の日は除く）。当たりの日の群れの平均の尾数が、当たりでない日（群れがある日）の平均の 1.8 倍以上。
4. 新しい場所の群れ：seed 77・101 で 8〜67 日に、`tatsu_aji`・`okigyo_aji`・`okigyo_madai`・`tatsu_b`・`tatsu_top`・`okigyo_isaki`・`tatsu_rock`・`okigyo_rock` の群れがそれぞれ 1 回以上出て、その中心（衛星 `-c\d+` を除く）はすべて y 9300 以下。
5. 噂：seed 77 で 2〜120 日の `briefingReports` を見て、`originId` が `-hit-` を含む報告が 10 回以上ある。そのすべてで、`obsDay = d - 1` に `hitOf(seed, d - 1, その場所) > 1`（場所は `originId` の最後の id で `hitGrounds()` から引く）、`speaker === 'gen'`、`kind === 'catch'`、`count >= 1`。
6. 候補：噂のある朝（5 で見つけた日のうち `methodId === 'handline'` の最初の日）に `acquireBriefing` した profile で `buildCandidates` をすると、その噂の `area` の一本釣りの候補が出る（`coast.test.js` (e) の書き方にならう）。
7. `GROUNDS` に 5 の名前が入っている。`CHART_LABELS` に `'辰の瀬'` と `'沖の大型魚礁'` がある。

既存テストで、群れの数や場所の並びを数えているもの（`coast.test.js` など）が落ちたら、**新しい場所の分だけ**直す（目安の数は変えない）。直せないときは「未決事項」に書いて止まる。

---

## 段3（Sonnet・medium）：船・装備の値段と経費を上げる（魚の値段は変えない）

### 試算（計画役、`tools/econplan.mjs` と同じ考え方）

- 入力は「いろいろな漁を混ぜた自動の漁師の 1 日の売上」：和船 Lv1 5 万・Lv5 6 万、中型（甲板員つき）12 万。これに 0.5（ふつうの人）か 1.0（上手な人）を掛ける。もう少し釣れない人の目安として 4 万・4.8 万・10 万でも測った。
- 船（と下取り）を ×2、装備を ×1.3、経費を 氷・餌など 3,000・燃料 和船 100/km・中型 200/km・甲板員 12,000 にすると：

| 遊び方 | 中古の中型船 | 魚探 ES-2 | LED 灯 | メタハラ灯 | ソナー | 新艇の中型船（全部そろう） |
|---|---|---|---|---|---|---|
| ふつう（売上 5万/6万/12万 の半分） | 17日目 | 20日目 | 27日目 | 38日目 | 47日目 | **61日目** |
| ふつう（売上 4万/4.8万/10万 の半分） | 21日目 | 25日目 | 34日目 | 49日目 | 61日目 | 79日目 |
| 上手（売上 5万/6万/12万 そのまま） | 8日目 | 10日目 | 12日目 | 17日目 | 21日目 | 27日目 |
| （今：ふつう） | 11日目 | 14日目 | 19日目 | — | 32日目 | 38日目 |

- 1日の経費は、和船で約 3,700（今 1,920）、中型の近場（往復 14km）で約 17,800（今 約 10,500）、中型の遠出（往復 50km）で約 25,000。釣れない日は和船でも赤字になる。

### 変更

1. `game/src/core/data.js` の値段（`price:`）を次のとおりにする（ほかの項目は変えない）：

| 品 | 今 | 新 |
|---|---|---|
| `sounder_es1w` | 35000 | 46000 |
| `sounder_es2` | 70000 | 91000 |
| `sounder_sv1` | 180000 | 234000 |
| `reel_electric` | 22000 | 29000 |
| `troll_tr1` | 15000 | 20000 |
| `troll_tr2` | 55000 | 72000 |
| `longline_ll1` | 18000 | 24000 |
| `sonar_cs1` | 300000 | 390000 |
| `hauler_lh1` | 40000 | 52000 |
| `rod_jg1` | 18000 | 24000 |
| `lights_ld1` | 90000 | 117000 |
| `lights_mh1` | 150000 | 195000 |
| `machine_af1` | 45000 | 59000 |
| `LONGLINE_LINES.extraPrice` | 15000 | 20000 |
| `BOAT_OFFERS` `new_cruiser` | 420000 | 840000 |
| `BOAT_OFFERS` `used_cruiser_a` | 230000 | 460000 |
| `BOAT_OFFERS` `used_cruiser_b` | 320000 | 640000 |
| `BOAT_OFFERS` `new_skiff` | 120000 | 240000 |
| `BOAT_OFFERS` `used_skiff` | 70000 | 140000 |
| `BOATS.skiff_1.tradeIn` | 40000 | 80000 |
| `BOATS.cruiser_2.tradeIn` | 180000 | 360000 |

   ジグなどの消耗品の値段（あれば）は変えない。

2. 経費：
   - `ECONOMY.tripBaseCost` 1500 → **3000**（コメントは「氷・餌など1航海の定額（PLAN_R20 段3）」）
   - `ECONOMY.fuelPerKm` 60 → **100**
   - `BOATS.skiff_1.fuelPerKm` 60 → **100**、`BOATS.cruiser_2.fuelPerKm` 110 → **200**
   - `CREW.wage` 8000 → **12000**
   - 集魚灯の発電（`lights.fuelPerHour`）は今のまま。
   - 各行に `// PLAN_R20 段3（C413）` と付ける。
3. `game/tools/econplan.mjs`：
   - 中型船の 1 日の距離 `kmC` の既定を 9 → 14 にする。
   - 買う順番の一覧の `LED集魚灯 LD-1` の後に `['メタハラ集魚灯 MH-4', E.lights_mh1.price]` を、`ソナー CS-1` の後に `['自動釣り機 AF-1', E.machine_af1.price]` を 2 行足す。
   - 先頭のコメントに「PLAN_R20：目安は、ふつう（human 0.5、売上 5万/6万/12万）で中古の中型船が 20 日目ごろ、全部そろうのが 60 日目ごろ」と 1 行足す。
4. 文：`DIFFICULTY.normal.desc` の「釣れない日は赤字」は今のままでよい（今度は本当にそうなる）。画面や手引きに金額を書いた所はない（計画役が確かめた）。

### 確認（Sonnet が行う）

1. `node tools/econplan.mjs '{"human":0.5,"lv1s":50000,"lv5s":60000,"lv5c":120000}'` の出力で、中古の中型漁船A が 14〜22 日目、新艇の中型漁船 が 52〜70 日目。結果を VALIDATION に書く。
2. `game/tests/economy_r20.test.js` を新しく作る：
   - 上の表の値段が data.js にそのとおり入っている（品ごとに `assert.equal`）。
   - 和船で 7km 走った航海の経費が `3000 + 7 × 100`、中型で甲板員ありで 14km が `3000 + 14 × 200 + 12000`（`settle` を使う。`m4.test.js` の 125〜126 行の書き方にならう）。
3. 値段や経費の数を直接書いている既存テストが落ちたら、**新しい数に合わせて**直す（理屈は変えない）。
4. 古いセーブ：値段は買うときに data.js から読むので、セーブの形は変わらない。`SAVE_SCHEMA` は上げない。今持っている船の下取りは新しい下取り額になる（それでよい）。

---

## 未決事項

### 段1（Sonnet が止まった）：数を入れたら既存テスト 4 件が落ちた。下限を下げるだけでは直らない

`data.js` の 3 か所と `tests/catch_r20.test.js` は入れ済み（新しいテストは通る）。`npm test` は 447 件中 443 通過・4 失敗。

1. `tests/boat.test.js:161`「two reel stations land more…」：**関係を見るテスト**。`reel_hand` 1 台 10 尾、2 台 20 尾でちょうど 2 倍になり、`twoHand < one * 2`（「手が共有なので 2 倍未満」）が落ちる。電動 2 台は 32 尾（`twoElec > twoHand * 1.3` は通る）。釣れる数が少なくなって整数の丸めで 2 倍に届いた形。数を変えずに通すには、このテストの 600 秒を延ばすなど、テスト側の直しが要る。
2. `tests/flow.test.js:56`（A01）：5 航海の合計（今 10・13・4・22・10 ＝ 59 尾、`> 50` は通る）だが、`history[4].level >= 3` が落ちる（今 level 2、段1 前は 3）。一本釣りの当たりが減って経験値が貯まるのが遅くなった。目安の数（Lv3）を変えるか、航海の数・時間を増やすかの判断が要る。
3. `tests/ika.test.js:53`「イカ釣り needs the lamp…」：集まった数は 48（`>= 20` は通る）、釣れた数が 4（`>= 10`）。計画の目安（0.45 倍＝4.5）に 0.5 杯足りない。`>= 4` に下げてよいか。
4. `tests/ika.test.js:104`「settlement of an evening trip」：18.5 時から 1 時間で**ケンサキが 1 杯も釣れない**（下限ではなく 0 のため、下限を下げても直らない）。操業時間を延ばす（例 2 時間）などテスト側の直しが要る。

どれも「下限だけ下げる」の範囲を超えるか、関係を見るテストなので、計画役（Opus）の判断を待つ。段2・段3 は未着手。

### 決定済み（計画役、2026-12-09）

計画役が直して `npm test` を通した（目安の意味は変えず、試す時間だけ延ばした）：

1. `boat.test.js`：試す時間を 600 秒 → 1800 秒に（数が少ないと丸めで 2 倍に届くため。関係の目安はそのまま）。
2. `flow.test.js` A01：1 回の流しを 480 秒 → 720 秒に（時合の外の当たりが減ったぶん。Lv3 の目安はそのまま）。
3. `ika.test.js` 「needs the lamp」：釣れた数の下限を 10 → 4 に（計画の 0.45 倍の目安どおり）。
4. `ika.test.js` 「settlement of an evening trip」：操業を 1 時間 → 2 時間に。

段2 から続ける。
