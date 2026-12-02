# PLAN_R6：反応をたどって群れに着く・沖の爆発力・反応で食いが変わる

作成：2026-12-01（Opus）。実装：Sonnet 5.5。段ごとに上から順に。

## ユーザーの要望（2026-12-01）

> 魚が少なくて退屈。一箇所見つければ釣れるが、見つけられない時間が長い。大なり小なり反応が見つかり、そこからベストな反応を探っていけるようにしたい。試遊用AIを立ち上げて複数ポイントを回って確認して。
> 沖に行くほど爆発力があり、魚影が濃い。ただ、反応によって食いが変わってくる。そんなバランスにしてほしい。

（参考：ユーザーの実機の結果画面。中型漁船・甲板員・ジギングでカンパチ22本 160kg、差引 +193,529G。Pixel 8 の性能表示は 60fps・処理 6.8ms で、重さは解決している。）

## 試遊AIでの測定（Opus、`tools/playbot.mjs`）

試遊AI＝魚探の絵（ピンごとの魚の反応の強さと深さ）だけを見て探す自動の船。群れの本当の位置は使わない（反応が何の魚だったかを、あとで記録するときだけ使う）。中型漁船・ES-2・電動リール2・ジギング竿。6か所 × 6日（seed 77、61・64・67・70・82・85日目）。

**探す（各地30分、2.4km四方を400m間隔の線で走る＝15km）**

| 場所 | 魚の反応が映ったピンの割合 | 最初の反応（小/中/大）までの分 |
| --- | --- | --- |
| 近海・北の瀬 | 10〜16% | 0〜1 / 0〜2 / 1〜2 |
| 中・7km | 0〜2% | ほぼ見つからない（6日中3日は反応ゼロ） |
| 北の島の南 | 0〜4% | 4〜5（見つかる日もある） |
| 北の島より北 | 0〜4% | 6日中3日は反応ゼロ |
| 沖・24km | 0〜1% | 12〜22 |
| 遠・沖の大島の東 | 1〜4% | 0〜9 |

**釣る（各地120分。反応0.3以上で止まり、その魚に合う漁法で釣る。12分釣れなければ次へ）**

| 場所 | 2時間の釣果（6日平均） | 探していた時間 | 止まった回数（釣れた回数） |
| --- | --- | --- | --- |
| 近海・北の瀬 | 13本 7.0kg | 27分 | 30（13） |
| 中・7km | 2本 1.3kg | 79分 | 17（3） |
| 北の島の南 | 10本 3.5kg | 67分 | 22（10） |
| 北の島より北 | 2本 3.6kg | 84分 | 10（4） |
| 沖・24km | 5本 3.9kg | 74分 | 17（9） |
| 遠・沖の大島の東 | 6本 2.3kg | 81分 | 14（5） |

**分かったこと**

1. **沖は2時間のうち75〜85分が「何も映らない」時間。** ユーザーの言う「見つけられない時間が長い」がそのまま数字に出ている。
2. **反応は「ない」か「真っ赤」かの二択。** 見つかる反応のほとんどは強さ0.9〜1.0。弱い反応から強い反応へたどる手がかりがない。
3. **反応の強さと食いがつながっていない。** 強さ0.9〜1.0のマダイ・ヒラマサ・カンパチの反応で、0本のことが多い。食いを決めるのは潮・時間・その日の気分（`activityAt`）だが、それが絵に出ないので、プレイヤーには読めない。
4. **小さい群れを増やすだけでは足りない**（試作して確かめた）。魚探は真下の幅およそ100m（水深80mで直径40m）しか見ない。沖に小群を約2,500群足しても、映ったピンの割合は 0〜2% → 1〜4% にしか増えず、計算は2倍に重くなった。**広く薄く散った魚（散り魚）**がないと、走っていても何も映らない。
5. **群れのまわりの小群（子群れ）**は、計算がほとんど増えない（群れ530→1020で、1ステップ 0.13〜0.16ms のまま）。近くまで来たときに「中くらいの反応」を作るのに使える。

## 決めたこと（設計）

反応を3段に重ねる。走っている船から、遠くても何か映り、近づくほど濃くなり、最後に本体（大きな反応）に着く。

| 段 | 何か | 絵 | 範囲 | 釣れ方 |
| --- | --- | --- | --- | --- |
| 小：**散り魚** | 群れのまわりに広く薄く散った魚。群れに付いている | ぽつぽつした点（1ピンに0〜2個） | 群れの中心から σF＝250〜900m（沖は ×1.8 まで） | ほとんど釣れない（たまに1本） |
| 中：**子群れ** | 本体から離れた小さな群れ（本体の6%前後） | 小さな塊 | 本体から 200〜1,500m（沖は 2,250m まで） | 本体と同じ食い方。少しずつ釣れる |
| 大：**本体** | 今までの群れ | 大きな塊 | 今までどおり | 今までどおり |

- **点が増える向きへ走れば、子群れ・本体に着く。** これが「反応からベストを探る」の手がかりになる。
- **沖ほど魚影が濃い**：沖（`w`：港から 4km で0 → 9km で1。`applyZoneLuck` と同じ）ほど、散り魚が広く多く、子群れが多く遠くまで広がり、魚も足す（近海は本体から分けるだけで、魚の総数は変えない）。
- **反応で食いが変わる**：その日の群れの気分（`mood`）と、そのときの食い（`activityAt`）を、反応の形に出す。
  - 食いが立っている：底から浮いて、縦にふわっと広がる（**浮いた反応**）
  - 渋い：底にべったり張り付いて、締まった平たい塊（**べた底の反応**）
  - 中層の魚（青物など）：食いが立つとベイトを追って浅く上がり、渋いと深く沈んで締まる
- **沖は当たり外れが大きい**：沖の群れは「食いが立つ」「渋い」の日が多い（近海は「ふつう」が多い）。立っていれば爆発、渋ければ映っても食わない。
- プレイヤーへの手がかり：仲間の経験則（「べた底の反応は食わん」など）、図鑑・遊び方の説明、魚探の絵そのもの。**群れの本当の状態は表示しない**（CLAUDE.md の方針どおり）。

守ること：最初の6日（筋書きの日）は変えない。小型和船の海（y 3300 より手前）の稼ぎは大きく変えない。漁獲は今のきまり（漁獲 ≦ 針の位置の密度から出る候補・手の数・群れの残り・魚倉）のまま。釣った魚は群れから引く（散り魚も同じ群れから引く）。

## 段1：散り魚（小さな反応）— Sonnet 5.5・high

### 変更

1. `src/core/data.js` に追加：
   ```js
   /**
    * 散り魚（本作設定）: around every school some fish are spread wide and thin — on the sounder a few dots a ping, more of them
    * the nearer the school. `share`: the school's fish that are spread (taken from its counts for the echo and the catch; the
    * school keeps its counts — they are the same fish, drawn twice). σF = clamp(k·σH, minR, maxR) × (1 + (farK − 1)·w)
    * (w: 0 near → 1 far, as in applyZoneLuck). `zK`: how much taller than the school the spread is. `dotTs`: how strong a dot is.
    */
   export const FRINGE = { share: 0.35, k: 6, minR: 250, maxR: 900, farK: 1.8, zK: 3, dotTs: 0.42, minTotal: 20 };
   ```
2. `src/core/world.js`：
   - `fringeSigma(s)`：上の式で σF を返す（`w` は `applyZoneLuck` と同じ式。`s.a` から計算し、`s._fs` にしまっておく）。根魚（`s.reef` か `s.hug`）・アマダイ（`habit === 'burrow'`）・`schoolTotal(s) < FRINGE.minTotal` の群れは 0（散り魚なし）。
   - `fringeDensity(s, p, x, y, z, bottom)`：散り魚の密度（尾/m³）。水平は σF のガウス、上下は本体の深さ `pz`（`schoolDensity` と同じ求め方。`p.zTop` のベイトの柱は柱の中心）を中心に σz·zK のガウス。数は `FRINGE.share × schoolTotal(s)`。水平 3σF より外は 0。
   - `densityAt`（漁獲に使う）：各群れについて `schoolDensity` に `fringeDensity` を足す。群れを外す距離の判定（`lim`）を `rc.R + max(6σH, 3σF)` にする。`best`（いちばん濃い群れ）の選び方は本体の密度で今までどおり。
   - `posesAt` の空間索引・`reachOf`：散り魚の届く範囲（3σF）を含めて引けるようにする。**`posesAt` の呼び手が渡す `r` に 3σF を足すのではなく**、`reachOf(s)` の半径に `3·σF` を足した値で索引に入れる（σF は群れごとに一定）。
3. `src/core/sounder.js` `pingColumn`：
   - 群れの候補集め（`clouds`/`singles` のループ）とは別に、`fringe` の候補を集める：`fringeSigma(s) > 0` で、中心までの距離 ≦ 3σF の群れ。
   - 各候補について、ビームの中の散り魚の数の期待値 `λ = share·n · G2(d; σF) · π·(z̄·tanA)²`（`z̄` は本体の深さ、G2 は2次元ガウス）。`λ` を0〜2個の点に：`k = floor(λ + hashFloat(pingIndex, 本体のnoiseSeed, 31))` を 0〜2 に丸める。各点の深さは本体の深さ ± σz·zK のガウス（`gauss(本体のnoiseSeed + pingIndex, 点の番号, 本体のnoiseSeed)` を使う）、底より上だけ。強さ `FRINGE.dotTs × (0.75 + 0.25·hash)`。1〜2ビン（0.5m）の点として `fishV` に `max` で書く。
   - 返す値に `fishZ` を足す：`fishV` だけ（水の層・泡を含めない）で重みをつけた魚の深さ。`fishDepth` は今までどおり（使っているところを変えない）。
   - ソナー・サイドビューは変えない（散り魚は映さない）。
4. `tools/playbot.mjs`：最良の反応の「魚」の深さに `fishZ` を使う（今は `fishDepth`）。

### テスト（`tests/fringe.test.js` を新しく）

- `fringeSigma`：近海の群れ（港から3km）は 250〜900m、沖の群れ（20km）はその1.8倍以内で近海より大きい。根魚・アマダイ・小さい群れ（19尾）は 0。
- `fringeDensity`：中心で最大、σF で中心の 0.55〜0.65 倍、3σF の外で 0。水平の積分（格子で数える）× 上下の積分 ≒ `share × n`（±10%）。
- `densityAt`：群れの中心から 2σF 離れた点の密度 > 0、本体の中心の密度は前と同じ（±1%、散り魚の分だけ増える：中心の本体密度の 1% 未満）。
- `pingColumn`：散り魚の範囲を船で横切る（σF の −2〜+2 を40ピン）と、点のあるピンの数が中心付近で多い（中央の10ピン ≧ 外側の10ピンの2倍）。根魚だけの場所では点が出ない。同じ入力なら同じ絵（決定的）。
- 漁獲のきまり：散り魚の範囲で一本釣り30分（群れの中心から 1.5σF）→ 釣れた数 ≦ その群れの残りの減った数（群れから引いている）。

### 確かめる

- `node tools/simbench.mjs`（3回の中央値）≦ **0.20ms**、`node tools/simbench.mjs 2962 handline 1200 2800` ≦ **0.60ms**。超えたら、`pingColumn` の散り魚の候補集めを「本体の `reachOf` の索引で 3σF 以内」に絞る（全群れのループをしない）。それでも超えたら止めて「未決事項」へ。
- `node tools/playbot.mjs 61,64,67,70,82,85 77 30 0`：反応の映ったピンの割合が、近海以外で 0〜4% → **6% 以上**になること（ここで届かなくても段3で合わせるので止めない。数字を記録する）。
- `npm test`・`npm run lint`。`simgolden` は変わる（新しい値を記録）。

### 段1で実際にやったこと（Sonnet・記録）

- 計画どおり。違いは3つ：①点の強さを 0.42 → **0.3**（C259）。②`reachOf` に `fs`（散り魚の広がり）を持たせ、`R` に「3σF が 6σH より長い分」を足した（`fringeSpread(s)` を `world.js` から出し、`tests/perf.test.js` の「全部を調べる」側も同じ式にした）。③`densityAt` の群れ選びは「本体＋散り魚の密度の合計」（本体から離れると散り魚だけになるため。本体の近くでは今までと同じ）。
- 数字は `docs/VALIDATION.md` の「散り魚」。

## 段2：子群れ（中くらいの反応）と沖の魚影 — Sonnet 5.5・high

### 変更

1. `src/core/data.js` に追加：
   ```js
   /**
    * 子群れ（本作設定）: a school seldom stands alone — smaller groups of the same fish keep a few hundred metres off it and
    * move with it. Near the port they are split off the main school (the fish are not more); out at sea (w → 1) there are more
    * of them, they spread farther and they are added (the sea out there holds more fish).
    */
   export const SATELLITES = { min: 3, max: 6, farMore: 3, minD: 200, maxD: 1500, farD: 1.5, share: 0.06, sigmaK: 0.4, minSigma: 15, minTotal: 30, farAdd: 1 };
   ```
2. `src/core/season.js` `dayPlan`（筋書きでない日だけ。`openSeaSchools` を足したあと、`mood` を決める前）に `schools.push(...satellitesOf(seed, d, schools))`。`satellitesOf` は同じファイルに：
   - 対象：根魚（`reef`/`hug`）・`holdTo` のある群れ・ベイト（`SPECIES[sp].bait`）・`schoolTotal < minTotal` は除く。
   - `w` は港からの距離で `applyZoneLuck` と同じ式（4km→0、9km→1。`OFFSHORE.nearR/farR`）。
   - 数：`k = min + floor(r(871) · (max − min + 1)) + round(farMore · w)`。
   - i番目：`dist = minD + r(1)^0.7 · (maxD·(1 + (farD − 1)·w) − minD)`、`ang = r(2)·2π`、`share_i = share · (1 − 0.6·dist/maxD')`（`maxD'` はその群れの最大距離）。`r(j) = hashFloat(seed, d, keyOf(s.id), i, j, 872)`。
   - 子群れは本体の写し（`{...s}`）で、`id: ${s.id}-c${i}`、`a`・`b` を (dx, dy) だけずらす、`sigmaH = max(minSigma, s.sigmaH·sigmaK)`、`counts` = 本体の counts × `share_i`（s/m/l ごとに丸める）、`noiseSeed` = 本体の noiseSeed + i + 1。陸の上（`isLand`）や水深 6m 未満になる子群れは作らない。
   - 本体の counts を `× (1 − Σshare_i · (1 − w·farAdd))` にする（近海は分けるだけ、沖は足す）。
   - `mood` は子群れも `moodOf(seed, d, 子群れのid)`（本体と違う気分になることがある：小さい反応のほうが食うこともある）。
3. 1日試遊（`trial.js`）は `dayPlan` を使っているので、子群れもそのまま入る。`groundOf` は `-c数字` もそのまま鍵になる（変更なし）。

### テスト（`tests/satellites.test.js`）

- 筋書きの日（1〜6日目）は子群れがない。ふつうの日は、根魚・ベイト以外の大きい群れに子群れが `min`〜`max+farMore` 個ある。
- 近海の群れ（w=0）：本体＋子群れの魚の数の合計 = もとの本体の数（丸めの誤差 ±3尾）。沖の群れ（w=1）：合計がもとの本体より多い。
- 子群れの位置：本体から `minD`〜`maxD·farD` m、陸の上にない。決定的（同じ seed・日で同じ）。
- 子群れの `b`（動く群れの行き先）も同じだけずれている。

### 確かめる

- `simbench` ≦ 0.20ms・1日試遊の近海 ≦ 0.60ms。
- `playbot`（探す）：近海以外の「最初の 中（0.3以上）」の中央値を記録。
- 小型和船の一本釣り `node tools/econone.mjs handline 10,11,12,13 1 skiff_1` が **31,000〜43,000G**（今 36,881G）。外れたら `SATELLITES.share` を下げる（0.06→0.04）。2回やって外れたら止める。

### 段2で実際にやったこと（Sonnet・記録）

- 計画どおり。違い：①子群れには散り魚を付けない（`satellite` 印。付けると計算が重くなる）。②子群れの `area` は置かれた場所の名前にした（松じいの報告が本体の場所名を言わないように）。③計算の目標（≦0.20ms）を守るため、`posesAt` が `poses.live`（姿勢を求めた群れの番号）を持つようにし、`densityAt`・`echoCandidatesAlong`・`pingColumn` はそれだけ回る。
- 数字は `docs/VALIDATION.md` の「子群れ」。反応の映る割合は段1から変わらなかったので、段4で `SATELLITES.share`・`maxD` を上げて合わせる。

## 段3：反応の形で食いが分かる・沖は当たり外れが大きい — Sonnet 5.5・high

### 変更

1. `src/core/data.js`：
   ```js
   // 反応の形と食い（本作設定）: a school on the feed stands up off the bottom and loosens; a sulking one presses to the bottom
   // in a tight flat mat. `off`: multiplies the height off the bottom; `z`: the vertical spread; `h`: the horizontal spread;
   // `frac`: multiplies the depth of mid-water fish (青物…: on the feed they come up after the bait).
   export const MOOD_SHAPE = {
     usual: { off: 1, z: 1, h: 1, frac: 1 },
     contrary: { off: 1, z: 1, h: 1, frac: 1 },
     hot: { off: 1.9, z: 1.5, h: 1.15, frac: 0.8 },
     dull: { off: 0.5, z: 0.65, h: 0.8, frac: 1.12 },
   };
   // 沖の群れの気分（本作設定）: out at sea the days are more often all or nothing (w ≥ 0.5 uses these)
   export const MOODS_FAR = [
     { id: 'usual', p: 0.46, k: 1 },
     { id: 'contrary', p: 0.12, k: 1 },
     { id: 'dull', p: 0.22, k: 0.3 },
     { id: 'hot', p: 0.2, k: 1.7 },
   ];
   ```
2. `src/core/season.js` `moodOf(seed, d, id, w = 0)`：`w ≥ 0.5` なら `MOODS_FAR` を使う。呼ぶところ（`dayPlan` の最後）で、群れの `a` から `w` を計算して渡す（子群れは子群れの位置で）。
3. `src/core/world.js`：
   - `offBottomAt`：根魚・アマダイ・`fixedOffBottom` は今までどおり。それ以外の戻り値に `MOOD_SHAPE[mood].off` を掛ける（下限は今の各式の下限のまま）。
   - `looseness`：今のアジ・イサキの式に、全魚種で `MOOD_SHAPE[mood].z` を掛ける（`fixedOffBottom` の群れは1のまま）。
   - 中層の魚（`depthFrac` を使う2か所：`schoolPose` の 273行・280行あたり）：`frac` に `MOOD_SHAPE[mood].frac` を掛け、0.15〜0.92 に収める。
   - 水平の広がり：`schoolPose` が返す `hs` に `MOOD_SHAPE[mood].h` を掛ける（`hs` がない群れは `h` をそのまま入れる）。
   - **食いの強さ（`activityAt`）は変えない**（気分の `k` で今までどおり）。形が変わるだけ。
4. 仲間の経験則（`src/core/reports.js` の経験則のところ。`O${d}-...-rule-...` の並び）に2つ足す。出す日・人は次のとおり：
   - 源さん（一本釣り）、5日に1回（`d % 5 === 2`）：「反応が底にべったり張り付いとるときは、なんぼおっても食わん。底からふわっと浮いてきたら食い出す。」
   - 荒木船長（`fromDay` 以降）、4日に1回（`d % 4 === 1`）：「沖の群れは当たり外れが大きい。浮いた反応に当たれば一気に来るが、べた底の反応なら見切って次を探せ。点々と映る散った魚の濃いほうへ走れば、群れの本体がおる。」
5. 遊び方（`src/ui/manual.js`）の魚探の章に1段落：散り魚の点・子群れ・本体の見え方と、浮いた反応／べた底の反応の違い。図鑑の文言は変えない。

### テスト（`tests/moodshape.test.js`）

- 同じ群れで、`hot` の `offBottomAt` > `usual` > `dull`。中層の魚は `hot` のほうが浅い。根魚は気分で変わらない。
- `moodOf` に `w = 1` を渡すと、1,000個の群れで `hot` と `dull` の割合がそれぞれ 15〜27%（`w = 0` では 4〜8% と 8〜12%）。
- 経験則の2つが、その日の朝の案内に出る（`briefingReports`）。

### 確かめる

- `tools/playbot.mjs` の「釣る」に、止まった反応ごとの「底からの高さ」（`col.bottomCenter − col.fishZ`）を記録する列を足し、**底から5m以上浮いた反応で止まったときの1分あたりの釣果 ≧ 5m未満のときの 1.5倍**（全地点・全日の合計で）。届かなければ `MOOD_SHAPE.hot.off` を 1.9→2.4、`dull.off` を 0.5→0.4 にして1回だけやり直す。

### 段3で実際にやったこと（Sonnet・記録）

- 計画どおり。`MOOD_SHAPE` は計画の通りに入れ、確認で届かなかったので1回だけ強めた（hot.off 1.9→2.4、dull.off 0.5→0.4）。確認の目標（底から5m以上の反応の釣果 ≧ 5m未満の1.5倍）は2回とも届かず（0.14 対 0.15本/分）。理由と、底の近くの魚だけで見た高さ別の数字は `docs/VALIDATION.md`。目標の測り方の見直しを「未決事項」に書いた。気分の形は根魚・アマダイ・ベイトにはかけない（`moodShape`）。
- 仲間の経験則2つ（`O${d}-gen-rule-shape`・`O${d}-araki-rule-shape`）と、遊び方「魚探の読み方」の2項目を足した。

## 段4：合わせる（沖の爆発力・探す時間）— Sonnet 5.5・high

`PLAYBOT_FISH=1 node tools/playbot.mjs 61,64,67,70,82,85 77 0 0` と seed 5 でも同じ日を回し、次の目標に合わせる。合わせ方は**上から順に、1回に1つだけ**変えて測る。

| 目標 | 今 | 合格 |
| --- | --- | --- |
| A 反応の映ったピンの割合（探す30分、近海以外の6地点の各中央値） | 0〜4% | **6%以上** |
| B 最初の「小」までの分（近海以外、中央値） | 4〜22分 | **3分以下** |
| C 最初の「中」（0.3以上）までの分（近海以外、中央値） | 5〜22分 | **10分以下** |
| D 釣る120分のうち探していた時間（近海以外の平均） | 67〜84分 | **45分以下** |
| E 2時間の釣果kg：沖3地点（北の島より北・沖24km・遠）の平均 ÷ 近海 | 約0.5 | **1.3以上** |
| F 爆発力：沖3地点の日ごとの最大kg ÷ 近海の日ごとの最大kg | — | **2.5以上** |
| G 小型和船の一本釣り（10〜13日） | 36,881G | 31,000〜43,000G |
| H `simbench` 既定 / 1日試遊の近海 | 0.16 / 0.52ms | ≦0.20 / ≦0.60ms |

合わせる順番（届いたら次の目標へ）：

1. A・B が届かない → `FRINGE.share` 0.35→0.5、次に `FRINGE.farK` 1.8→2.4、次に `FRINGE.maxR` 900→1200。
2. C が届かない → `SATELLITES.maxD` 1500→2000、次に `SATELLITES.farMore` 3→5。
3. D が届かない → `OPEN_SEA.pMax` 0.6→0.7、次に `OPEN_SEA.cell` 1700→1500。
4. E・F が届かない → `OFFSHORE.farBase` 1.7→2.0、次に `MOODS_FAR` の `hot.k` 1.7→2.0、次に `SATELLITES.farAdd` 1→1.5。
5. G が外れた → 最後に変えた数字を戻す。H が外れた → 最後に変えた数字を戻し、その目標はあきらめて記録する。

各段の数字の表（目標 A〜H の今と、変えた数字）を `docs/VALIDATION.md` に残す。すべて試しても届かない目標があれば、止めずに「未決事項」に書いて段5へ進む。

### 段4で実際にやったこと（Sonnet・記録）

- 試遊AIの目標の測定を1つのコマンドにした（`node tools/playgoals.mjs <seed>`。`PLAYBOT_TUNE` で数字を一時的に変えて並べて試せる）。seed 77・5・123で測った。
- **計画の「上から順に1つずつ」では届かなかった**：散り魚を増やしても A は 1.2%→2〜4% にしかならず、効いたのは沖の群れの数（`OPEN_SEA`）だった。そこで計画の順番を入れ替え、`OPEN_SEA` → `farBase` → 食いが立つ割合 → 子群れ、の順に決めた（C262）。計画の「3. D が届かない → pMax 0.7・cell 1500」では足りず、0.9・1200まで上げた。
- 計算（H）を守るために、子群れの個数を計画の3〜6 → 2〜4に減らし、魚を厚くした（12%）。沖で個数を増やす `farMore` は0にした。
- 数字は `docs/VALIDATION.md` の「合わせる」。

## 段5：通しの確認・記録・公開 — Sonnet 5.5・medium

- `npm run lint`・`npm test`・`npm run build:page`・`npm run e2e`・`node tests/e2e/mobile.cjs`。e2e で落ちたら、筋書きの日（1〜6日目）は変えていないので、群れの数・位置を数えている確認を見直す（数を固定で数えている確認は、範囲で数えるように直す）。
- `node tools/simgolden.mjs` の新しい値を `docs/PLAN_PERF.md` の追記に書く。
- `docs/DECISIONS.md`（C259〜）・`docs/STATUS.md`・`docs/VALIDATION.md`。
- 公開ページ（https://claude.ai/artifact/Lc8UNWGpvdxYXdQuThEnwJ ）を更新。
- 返事：試遊AIの前後の表（目標 A〜F）、実際にやってほしいこと（沖で点の濃いほうへ走る・浮いた反応とべた底の反応を見比べる）。次は人による試遊。

### 段5で実際にやったこと（Sonnet・記録）

- `npm run lint`・`npm test`（292件）・`npm run build:page`・`npm run e2e`（121/121）・`node tests/e2e/mobile.cjs`（77/77）すべて通った。公開ページを更新。`simgolden` の新しい基準は PLAN_PERF 追記5。

## 段と担当

| 段 | 内容 | モデル | 考える深さ |
| --- | --- | --- | --- |
| 1 | 散り魚（点の反応）・`fishZ` | Sonnet 5.5 | high |
| 2 | 子群れ・沖で魚を足す | Sonnet 5.5 | high |
| 3 | 反応の形と食い・沖の気分・経験則・説明 | Sonnet 5.5 | high |
| 4 | 試遊AIで合わせる | Sonnet 5.5 | high |
| 5 | 通しの確認・記録・公開 | Sonnet 5.5 | medium |

## 未決事項

> **2026-12-02（Opus）決着**：1・2とも、`docs/PLAN_R9.md` の「目標の測り方の見直し」の表のとおりに改めた。測り直しは PLAN_R9 段2。
> **2026-12-02（Sonnet・段2の結果）**：R6段3（比 5.2）と C（4.5分）は新しい測り方で合格。E（0.72）・F（上位10% 0.84）は2回の試しでも届かず、PLAN_R9 の未決事項へ（`docs/VALIDATION.md`）。

2. **段4の目標のうち届かなかったもの**（seed 77 は全部合格）：seed 5・123 の C（中・7km で 0.3以上の反応まで17〜18分）、seed 5 の E・F（近海の当たりの日が特別に大きい）、seed 123 の F（2.30）。C は中・7km（港から4〜9km）の子群れを濃くする（`SATELLITES.share` を近海寄りで上げる）か、目標を「近海以外の地点の中央値 ≦10分」に改めるかで解決できる。E・F は試遊AIのばらつき（近海の当たりの日）で、ゲームの作りとしては「日によって近海のほうがいい」を残している。目標の測り方の見直しを Opus に確認。

1. **段3の確認の目標の測り方**：「底から5m以上の反応 ≧ 5m未満の1.5倍」は、いつも底から離れている青物が「5m以上」に入るため、形の効果が埋もれて届かない（0.14 対 0.15本/分）。底の近くの魚（アジ・マダイ・イサキ）だけで見ると 0〜3m 0.01、3〜6m 0.34、6〜10m 0.36（本/分）で形の効果は出ている。目標を「底の近くの魚だけで、3m以上の反応 ≧ 3m未満の3倍」に改めてよいか（Opus に確認）。段4へはこのまま進む（決定を変えずに数字だけ合わせる段のため）。
