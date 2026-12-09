// 手引き（R10）: a chaptered manual that can be opened at any time — in port or
// at sea — with figures. Tables are built from the game's own data (the
// season of each fish, how it feeds), and the sounder pictures are drawn with
// the game's own sounder (echoExamples.js), so the manual never drifts from
// the game. It only reads data; it never touches the simulation.
import { SPECIES, SEASONALITY, FEEDING, METHODS, EQUIPMENT, LONGLINE_LINES, PEERS, ORDERS } from '../core/data.js';
import { WATER_TEMP_MONTHLY } from '../core/sea.js';
import { SEASON_DAYS, YEAR_DAYS } from '../core/calendar.js';
import { ECHO_EXAMPLES } from './echoExamples.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['4', '5', '6', '7', '8', '9', '10', '11', '12', '1', '2', '3'];
const money = (n) => `${n.toLocaleString('ja-JP')}G`;

/** A small figure: the boat drifts down-tide across a school (why you stop up-tide of it). */
function driftFigure() {
  return `<svg class="mfig" viewBox="0 0 320 150" role="img" aria-label="潮上で止めて群れの上を流す図">
  <rect width="320" height="150" rx="8" fill="#0d2238"/>
  <defs><marker id="ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#7fd3ff"/></marker>
  <marker id="ay" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#ffd84d"/></marker></defs>
  <text x="12" y="20" fill="#7fd3ff" font-size="12">潮の流れ →</text>
  <line x1="12" y1="30" x2="300" y2="30" stroke="#7fd3ff" stroke-width="2" marker-end="url(#ar)" opacity=".6"/>
  <ellipse cx="190" cy="95" rx="55" ry="26" fill="#e0782f" opacity=".75"/><text x="168" y="99" fill="#fff" font-size="12">群れ</text>
  <path d="M60 90 l10 -6 l10 6 l-3 14 h-14 z" fill="#fff"/><text x="40" y="128" fill="#fff" font-size="11">ここで止める（潮上）</text>
  <line x1="84" y1="96" x2="268" y2="96" stroke="#ffd84d" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#ay)"/>
  <text x="200" y="135" fill="#ffd84d" font-size="11">流されながら群れの上を通る</text></svg>`;
}

/** The sonar's cone seen from the side: the beam leaves the boat at the tilt, the seabed is a ring where it lands, a school in the beam shows. */
function sonarFigure() {
  return `<svg class="mfig" viewBox="0 0 320 150" role="img" aria-label="ソナーのビームを横から見た図：ビームの中の群れは映り、外の群れは映らず、海底はビームが当たる所から先が輪になる">
  <rect width="320" height="150" rx="8" fill="#0d2238"/>
  <rect x="0" y="110" width="320" height="40" fill="#4a3d29"/>
  <line x1="0" y1="110" x2="320" y2="110" stroke="#c8a060" stroke-width="2"/>
  <line x1="0" y1="20" x2="320" y2="20" stroke="#7fd3ff" stroke-width="1" opacity=".6"/>
  <polygon points="30,22 320,94 320,110 186,110" fill="#9fffc8" opacity=".28"/>
  <line x1="30" y1="22" x2="253" y2="110" stroke="#9fffc8" stroke-width="1.5"/>
  <path d="M20 14 l10 -2 l10 2 l-3 8 h-14 z" fill="#fff"/><text x="46" y="14" fill="#fff" font-size="11">船</text>
  <text x="76" y="52" fill="#9fffc8" font-size="11">ビーム（俯角で下げる）</text>
  <ellipse cx="196" cy="84" rx="24" ry="9" fill="#e0782f" opacity=".85"/><text x="160" y="76" fill="#ffd84d" font-size="11">群れ：映る</text>
  <ellipse cx="108" cy="96" rx="20" ry="7" fill="#e0782f" opacity=".5"/><text x="64" y="86" fill="#cfe8ff" font-size="11">群れ：映らない</text>
  <line x1="186" y1="110" x2="186" y2="120" stroke="#ffd84d" stroke-width="1.5"/>
  <text x="96" y="134" fill="#ffd84d" font-size="11">ここから先は海底が映る（輪）</text></svg>`;
}

/** The own depth map: lines that were sounded, the gap the machine fills in (faint), and a small rock between the lines that it misses. */
function bathyFigure() {
  return `<svg class="mfig" viewBox="0 0 320 120" role="img" aria-label="自作海底図の図：測った線が3本、線の間は薄い色で補われ、線の間にある小さな根は見落とされる">
  <rect width="320" height="120" rx="8" fill="#0d2238"/>
  <rect x="60" y="22" width="100" height="80" fill="#28b4a0" opacity=".28"/>
  <rect x="160" y="22" width="100" height="80" fill="#2878d8" opacity=".28"/>
  <line x1="60" y1="22" x2="60" y2="102" stroke="#28c8a0" stroke-width="3"/>
  <line x1="160" y1="22" x2="160" y2="102" stroke="#3c9ae6" stroke-width="3"/>
  <line x1="260" y1="22" x2="260" y2="102" stroke="#5a6ee0" stroke-width="3"/>
  <circle cx="110" cy="64" r="10" fill="none" stroke="#ffd84d" stroke-width="1.5" stroke-dasharray="3 3"/>
  <text x="60" y="15" fill="#cfe8ff" font-size="11" text-anchor="middle">測った線</text>
  <text x="160" y="15" fill="#cfe8ff" font-size="11" text-anchor="middle">測った線</text>
  <text x="260" y="15" fill="#cfe8ff" font-size="11" text-anchor="middle">測った線</text>
  <text x="210" y="66" fill="#cfe8ff" font-size="11" text-anchor="middle">補った所（薄い色）</text>
  <text x="110" y="92" fill="#ffd84d" font-size="11" text-anchor="middle">見落とした小さな根</text></svg>`;
}

/** The tidal stream through half a cycle, with the four phases the fish feel. */
function tideFigure() {
  const pts = [];
  for (let i = 0; i <= 60; i++) {
    const x = 20 + i * 4.6;
    const y = 110 - Math.abs(Math.sin((i / 60) * Math.PI)) * 70;
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  const lab = (x, t, c) => `<text x="${x}" y="134" fill="${c}" font-size="11" text-anchor="middle">${t}</text>`;
  return `<svg class="mfig" viewBox="0 0 320 145" role="img" aria-label="潮の流れの強さと4つの局面">
  <rect width="320" height="145" rx="8" fill="#0d2238"/>
  <text x="12" y="18" fill="#9fb3c8" font-size="11">潮流の速さ（約6時間）</text>
  <polyline points="${pts.join(' ')}" fill="none" stroke="#7fd3ff" stroke-width="2.5"/>
  <line x1="20" y1="110" x2="296" y2="110" stroke="#4a6077"/>
  ${lab(26, '止まり', '#f0a07a')}${lab(80, '動き始め', '#7fe3a3')}${lab(158, '効いている', '#7fd3ff')}${lab(236, '緩み始め', '#ffd84d')}${lab(294, '止まり', '#f0a07a')}</svg>`;
}

/** 潮表: a reef in the stream — food on the face the stream meets, bait over it, the big fish under the bait. */
function faceFigure() {
  return `<svg class="mfig" viewBox="0 0 320 170" role="img" aria-label="瀬に潮が当たる面（潮表）にエサが溜まり、ベイトと青物が付く図">
  <rect width="320" height="170" rx="8" fill="#0d2238"/>
  <defs><marker id="af" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#7fd3ff"/></marker></defs>
  <text x="12" y="18" fill="#7fd3ff" font-size="12">潮の流れ →（北東へ＝上げ潮）</text>
  <line x1="14" y1="40" x2="120" y2="40" stroke="#7fd3ff" stroke-width="2" marker-end="url(#af)" opacity=".7"/>
  <line x1="14" y1="70" x2="105" y2="70" stroke="#7fd3ff" stroke-width="2" marker-end="url(#af)" opacity=".5"/>
  <path d="M0 150 C 70 150 110 150 130 128 C 150 100 175 82 200 82 C 228 82 245 110 262 130 C 280 148 300 150 320 150 L320 170 L0 170 Z" fill="#3a4b3e"/>
  <path d="M118 135 C 130 120 140 104 150 94" fill="none" stroke="#7fd3ff" stroke-width="1.5" stroke-dasharray="3 3"/>
  <g fill="#b7f0a8">${[[128, 112], [138, 100], [146, 118], [120, 98], [134, 88], [150, 106], [126, 126]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join('')}</g>
  <ellipse cx="122" cy="76" rx="26" ry="9" fill="#9fd0ff" opacity=".55"/><text x="96" y="62" fill="#cfe8ff" font-size="11">イワシ・アジ</text>
  <path d="M100 104 q8 -6 16 0 M120 112 q8 -6 16 0 M92 118 q8 -6 16 0" fill="none" stroke="#ff9a62" stroke-width="3"/><text x="58" y="138" fill="#ffb98f" font-size="11">青物（ベイトの下）</text>
  <text x="128" y="160" fill="#e8f3ff" font-size="11">潮表：潮が当たる面</text>
  <path d="M262 112 q14 -14 26 0 q-12 12 -26 0" fill="none" stroke="#7fd3ff" stroke-width="1.2" opacity=".6"/><text x="236" y="100" fill="#9fb3c8" font-size="11">潮裏（ヨレ）</text>
  <text x="196" y="76" fill="#cfe8ff" font-size="11" text-anchor="middle">瀬</text></svg>`;
}

/** The water temperature through the year (the season curve of this sea). */
function tempFigure() {
  const lo = 12;
  const hi = 28;
  const x = (i) => 30 + i * 24;
  const y = (t) => 120 - ((t - lo) / (hi - lo)) * 100;
  const pts = WATER_TEMP_MONTHLY.map((t, i) => `${x(i)},${y(t).toFixed(1)}`).join(' ');
  const seasons = [['春', 0, '#e48fb0'], ['夏', 3, '#2bb3c7'], ['秋', 6, '#d98a3a'], ['冬', 9, '#8ea3c2']];
  return `<svg class="mfig" viewBox="0 0 320 150" role="img" aria-label="1年の水温">
  <rect width="320" height="150" rx="8" fill="#0d2238"/>
  ${seasons.map(([n, i, c]) => `<rect x="${x(i) - 12}" y="16" width="72" height="108" fill="${c}" opacity=".12"/><text x="${x(i) + 24}" y="30" fill="${c}" font-size="12" text-anchor="middle">${n}</text>`).join('')}
  <polyline points="${pts}" fill="none" stroke="#ffd84d" stroke-width="2.5"/>
  ${WATER_TEMP_MONTHLY.map((t, i) => `<text x="${x(i)}" y="140" fill="#9fb3c8" font-size="10" text-anchor="middle">${MONTHS[i]}月</text>`).join('')}
  <text x="6" y="${y(14) + 4}" fill="#9fb3c8" font-size="10">14℃</text><text x="6" y="${y(26) + 4}" fill="#9fb3c8" font-size="10">26℃</text></svg>`;
}

/** 旬の表: each fish by month, from the general seasonal table. */
function seasonTable() {
  const rows = Object.entries(SEASONALITY)
    .filter(([sp]) => SPECIES[sp] && !SPECIES[sp].bait)
    .map(([sp, s]) => `<tr><th>${esc(SPECIES[sp].name)}</th>${s.months.map((v) => `<td class="heat" style="--h:${v.toFixed(2)}" title="${Math.round(v * 100)}%"></td>`).join('')}</tr>`)
    .join('');
  return `<div class="table-wrap"><table class="data season-table"><tr><th></th>${MONTHS.map((m) => `<th>${m}</th>`).join('')}</tr>${rows}</table></div>
  <p class="note">色が濃いほど多い（一般に言われる旬の目安）。その年の水温によって前後し、外れる年もあります。</p>`;
}

const PHASES = ['止まり', '動き始め', '効いている', '緩み始め'];
/** How each fish is said to feed with the tide and the light (FEEDING). */
function feedingTable() {
  const groups = [
    ['aji', 'isaki', 'masaba'],
    ['madai', 'akaamadai'],
    ['kasago', 'kijihata', 'akahata', 'oomonhata', 'ara', 'kue'],
    ['buri', 'hiramasa', 'kanpachi', 'sawara', 'yokowa', 'shiira'],
    ['kensaki', 'yari'],
  ];
  const mark = (v, top) => (v >= top * 0.95 ? '◎' : v >= 1 ? '○' : v >= 0.6 ? '△' : '×');
  const rows = groups
    .flat()
    .map((sp) => {
      const f = FEEDING[sp];
      const top = Math.max(...f.tide);
      const light = f.night > f.day ? '夜' : f.dawn >= 0.5 ? '朝まずめ◎' : f.dawn + f.dusk > 0.4 ? 'まずめ○' : '日中も';
      return `<tr><th>${esc(SPECIES[sp].name)}</th>${f.tide.map((v) => `<td class="c">${mark(v, top)}</td>`).join('')}<td>${light}</td></tr>`;
    })
    .join('');
  return `<div class="table-wrap"><table class="data"><tr><th>魚</th>${PHASES.map((p) => `<th>${p}</th>`).join('')}<th>時間帯</th></tr>${rows}</table></div>
  <p class="note">◎よく食う ○食う △渋い ×ほとんど食わない（漁師や釣り人の間で言われる通説を単純にしたもの）。</p>`;
}

/** The sounder pictures: a canvas per example, drawn after the manual opens (see drawManualFigures). */
function echoGallery() {
  // the examples by kind, in the order they first appear
  const groups = [];
  for (const ex of ECHO_EXAMPLES) {
    const name = ex.group || 'その他';
    let g = groups.find((x) => x.name === name);
    if (!g) groups.push((g = { name, list: [] }));
    g.list.push(ex);
  }
  const fig = (ex) => `<figure><canvas class="echo-ex" data-echo="${esc(ex.id)}" width="300" height="150"></canvas><figcaption><b>${esc(ex.title)}</b>${esc(ex.text)}</figcaption></figure>`;
  return `${groups.map((g) => `<h3>${esc(g.name)}</h3><div class="echo-gallery">${g.list.map(fig).join('')}</div>`).join('')}
  <p class="note">図はゲームの二周波魚探 ES-2 で、毎秒約1.5mで群れの上を通ったときのもの（右端が新しい）。小型魚探 ES-1 はビームが広く、細かい違いがつぶれて見えます。実際の海では、同じ魚でも日・潮・時刻で違って見えます。</p>`;
}

const methodChapter = (id, what, where, steps, tips) => ({
  id,
  title: METHODS[id].name,
  body: () => `<p>${esc(METHODS[id].detail)}</p>
    <dl class="kv"><dt>獲れる魚</dt><dd>${esc(what)}</dd><dt>場所</dt><dd>${esc(where)}</dd></dl>
    <h3>手順</h3><ol>${steps.map((s) => `<li>${s}</li>`).join('')}</ol>
    ${tips.length ? `<h3>コツ</h3><ul>${tips.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}`,
});

export const MANUAL_CHAPTERS = [
  {
    id: 'start',
    title: 'はじめに',
    body: () => `<p>小さな漁港から船を出し、毎日どこで何を獲るかを自分で決める漁師の暮らしです。<b>探す・決めるのはあなた</b>、仕掛けを落とす・タナを合わせる・巻き上げるといった<b>繰り返しの作業は自動</b>です。同じ漁を繰り返すと腕前（Lv）が上がって手際が良くなり、装備や船を良くすると一度に扱える量が増えます。</p>
    <h3>1日の流れ</h3><ol>
    <li><b>港</b>：季節の札・仲間の話・自分の日誌・今日の予報を見て、狙い（候補A〜D）を選ぶか、決めずに出港。休んでもかまいません。</li>
    <li><b>海</b>：魚探・ソナー・海図・海面の手掛かりで群れや根を探し、止まって（または走りながら）操業開始。</li>
    <li><b>帰港</b>：<b>H</b>（帰港ボタン）で「<b>走って帰る</b>」（魚探・ソナーで探しながら）か「<b>すぐ港へ</b>」（走る時間を省き、走ったのと同じ時間・燃料がかかったことにして港へ）を選びます。港に着くと自動で水揚げ・精算・保存。日暮れが近づくと自動で（走って）帰ります。</li></ol>
    <p>帰港後の画面の「今日の操業の答え合わせ」には、操業1回ごとに、群れの上にいたか・その時間に食いが立っていたか、その理由が文字で出ます。海の上では分からなかったことも含みます。海の上の候補や魚探には流れません。</p>
    <p>終わりはありません。1年は${YEAR_DAYS}日（春・夏・秋・冬が${SEASON_DAYS}日ずつ。季節の長さは新しく始めるときに選べます）で、季節がめぐるたびに海と魚が変わります。</p>
    <p class="note">この手引きはいつでも開けます（港の「手引き」、海の上の「？」）。</p>`,
  },
  {
    id: 'helm',
    title: '操船',
    body: () => `<h3>前進・後進のレバー</h3><p>画面の<b>レバー</b>を上に倒すと前進、下に倒すと後進。真ん中の<b>中立</b>で止まります。つまみをドラッグするか、目盛り（全速・半速・微速・極微速・中立・後進）をタップ。キーボードは <b>W</b>（上へ）・<b>S</b>（下へ）。</p>
    <h3>舵</h3><p><b>◀舵・舵▶</b> を押している間だけ舵が切れます（<b>A</b>・<b>D</b>）。レバーの下の黄色い帯が今の舵の向き。</p>
    <h3>流される</h3><p>止まっていても船は潮と風で流されます。海図の<b>黄色い矢印</b>が実際に進んでいる向き（対地）、白い船の形が船首の向き。一本釣りや根魚釣りは、群れや根の<b>少し潮上</b>で止めて、流されながら上を通ります。外れたら<b>流し直し（R）</b>で流し始めた地点へ戻れます。</p>
    ${driftFigure()}
    <h3>根魚は「流れ」の向きで止める</h3><p>状況帯の<b>流れ</b>の札は、エンジンを止めたとき船が流される向き（潮と風の合計）です。風が強い日は、<b>潮の札と流れの向きが大きくずれます</b>（札が橙になります）。根魚釣りは、潮の向きではなく<b>流れの向き</b>で、根の上手に止めましょう。難易度が「ふつう」「やさしい」では、海図に3分先までの<b>予想の線</b>（黄色の点線）が出ます。「やさしい」は印の一覧の<b>流しの始点へ</b>で、その印の上を流れる止め場所へ向かえます。</p>
    <h3>窓の配置を変える（PC）</h3><p>海の上のボタン<b>窓の配置</b>を押すと海が止まり、海図・魚探・ソナー・操業・無線の窓を、見出しのドラッグで動かし、右下の角で大きさを変えられます（8px の格子・最小の大きさあり）。<b>保存</b>で、いまの並べ方（探す／釣る／海図を大きく）ごとに覚えます。窓が重なると赤く染まり、保存のときに並べ直せます。港の「設定」から、すべて既定に戻せます。スマホでの配置変更は、いまはありません。</p>
    <h3>移動の補助</h3><p>海図を「拡大」して行き先をタップし、<b>航路で移動（G）</b>。印の一覧の「ここへ」でもまっすぐ向かえます。帰港（<b>H</b>）も自動。どれも操船すると取り消せます。</p>`,
  },
  {
    id: 'chart',
    title: '海図と印',
    body: () => `<ul><li>海図（GPSプロッター）には、地形・水深・自分の航跡・印・仲間の話の場所・航路が出ます。<b>魚の位置は出ません</b>。</li>
    <li><b>航跡の水深</b>：どの魚探でも、走った所の水深が海図に色で残ります（ES-1・ES-1W はその日だけ）。</li>
    <li><b>自作海底図</b>（ES-2 以上）：走った線の水深が10mごとに残り、翌日以降も育ちます。線の間は機械が補います。薄い色は補った所で、実際と違うことがあります。線の間があくほど小さな根を見落とすので、細かく往復します。サイドビュー魚探（SV-1）は、左右それぞれ水深と同じ幅まで一度に測れます。${bathyFigure()}</li>
    <li><b>印</b>：<b>ソナー</b>の画面のタップ、<b>拡大した海図の長押し</b>（0.6秒。PCは右クリック）、<b>M</b>（現在地）で付けます。押すと名前・種類・メモと「<b>今日だけ</b>／<b>ずっと残す</b>」を決める窓が出て、<b>保存</b>を押すまで印は付きません（魚探・サイドビューのタップでは付きません）。<b>K</b> で一覧。「ずっと残す」印は翌日以降も残ります。</li>
    <li>拡大した海図は「全体・−・＋」で縮尺を変えられます。海図は止まった絵の上を船が動き、船が端に近づくと絵がまとめて動きます。広い縮尺では、近い印が<b>数字の丸</b>にまとまり、タップするとそこへ寄って拡大します。海図の「<b>表示</b>」で、印の種類（根・漁礁／魚群／ベイト／その他／今日の印／自動の印／仲間の話）ごとに出すかどうかを選べます。</li></ul>`,
  },
  {
    id: 'sounder',
    title: '魚探の読み方',
    body: () => `<p>魚探は船の真下を映し、右端が今、左へ行くほど過去です。いちばん下の太い帯が<b>海底</b>（岩は厚く、泥は薄く映る）。その上の色の塊が<b>魚の反応</b>で、青→緑→黄→赤の順に強くなります。</p>
    <p>反応の<b>形・高さ・濃さ</b>で、何の魚かの見当がつきます（確実ではありません）。</p>
    <ul><li><b>魚がいなくても映るもの</b>：昼は深く夜は浅くなるプランクトンの層、夏〜秋の水温躍層の細い線、浅場の二重の底、時化の泡。魚の反応と間違えないこと（「水の映り」の図）。</li>
    <li><b>ベイトの形</b>：底から立ち上がる柱は落とし込みでいちばん釣れる。表層の薄い帯や夜に散ったベイトは釣れにくい（「ベイトと青物」の図）。</li>
    <li><b>点・小さな塊・大きな塊</b>：群れのまわりには、散った魚が点々と映ります（ぽつぽつ薄い点）。点が濃いほうへ走ると、数百mおきに小さな群れ、さらにその先に群れの本体が見つかります。沖ほど広く、濃く散っています。</li>
    <li><b>魚群アラーム</b>：底から2m以上浮いた強い反応が3回続けて映ると、音と「いい反応！」のメッセージで知らせます（60秒はくり返しません）。港の「表示の軽さ」の欄で入／切できます。<b>大物</b>（その大きさの1.35倍以上の重さ）が獲れると、帰港の画面の上に「今日の大物」が出ます。特に大きい魚（1.6倍以上かつ1kg以上）は「大物！」と音で大きく知らせ、それより小さい良型は魚種ごとに航海で1回だけ小さく知らせます。自己記録は帰港の画面で祝います。</li>
    <li><b>浮いた反応とべた底の反応</b>：食いが立っている群れは底から浮いて、縦にふわっと広がって映ります。食い渋っている群れは底にべったり張り付き、締まった平たい塊に映ります。中層の青物は、食いが立つとベイトを追って浅く上がり、渋いと深く沈みます。沖は当たり外れが大きく、浮いた反応に当たれば一気に釣れ、べた底なら見切って次を探すのが手です（根魚はいつも底にいるので、この見分けは使えません）。</li></ul>
    <h3>画面の見方と操作（PC）</h3>
    <ul><li><b>色</b>：強い反応ほど赤茶。海底は赤茶の帯で、その下の尾が長いほど硬い底です。</li>
    <li><b>海底の帯と尾</b>：岩は厚く尾が長く、泥は薄く尾が短く映ります。砂はその中間、礫は岩に近めです。</li>
    <li><b>底質の帯</b>（ES-2 以上）：絵の下の細い帯と上の字で、底質を色で出します。茶＝泥、淡い黄＝砂、灰＝礫、赤茶＝岩。水深 5〜100m で出て、ときどき外れます。</li>
    <li><b>アマダイ</b>は魚探に映りません。アカアマダイは泥、シロアマダイは砂の底にいます。底質が探す手掛かりになります。</li>
    <li><b>感度</b>（<b>4</b>・<b>5</b>、窓の上でホイール）：上げると薄い反応も出ますが、雑音も増えます。</li>
    <li><b>レンジ</b>（<b>8</b>・<b>9</b>、<b>0</b>で自動）・<b>シフト</b>：見たい深さだけを大きく映します。</li>
    <li><b>拡大</b>（<b>6</b>）：海底追尾は底を平らな線にして、底から何m浮いているかを読みます。海底拡大は底の起伏を残したまま、部分拡大は選んだ深さだけを拡大します。</li>
    <li><b>二周波</b>（<b>7</b>）：低周波は広く、高周波は真下を細かく見ます。低周波だけに映る反応は、真下ではなく横にいます。</li>
    <li><b>二周波機の自動の棚</b>：高周波に何も映らないときは、低周波の反応に棚を合わせます。</li>
    <li><b>Aスコープ</b>（絵の右の細い帯）：今の1回の反射です。履歴ではなく、今この瞬間の強さを棒で見せます。</li>
    <li>これらは<b>見え方だけ</b>を変えます。自動の棚は、標準の感度の絵を読みます。</li></ul>${echoGallery()}`,
  },
  {
    id: 'search',
    title: 'ソナー・左右・海面',
    body: () => `<h3>ソナー（サーチライトソナー CS-1）</h3>${sonarFigure()}
    <ul><li>画面は船首が上。中心が自船。外へ行くほど遠く、深い所を見ています。</li>
    <li>俯角 5°：表層〜中層を遠くまで。俯角を大きくすると、近くの深い所。近づくほど下げます。</li>
    <li>海底は輪。浅い側は輪が内へ寄り、深い側は外へ逃げます。輪の内側のこぶが瀬・漁礁、その向こうの黒い所は影です。</li>
    <li>群れは横に伸びたかたまり。芯が赤茶、縁が黄〜青。遠いほど横長に映ります。</li>
    <li>底の魚は海底の輪に隠れます。俯角を 1〜2° 浅くして、輪の内側の縁に出るこぶを探します。</li>
    <li>刻みを粗く（24°）すると速く回り、絵は粗い。見つけたら扇形に絞って細かく（6°）。</li>
    <li>俯角 5°未満は海面の反射が出ます（風の日は多い）。中心の赤い点は送信の残りで、すぐ近くは映りません。走っている間は船尾側に雑音が出ます。</li>
    <li>感度を上げると弱い反応も出ますが、雑音と海底も強くなります。</li>
    <li>何の魚かは出ません。真上で魚探に映して確かめます。距離は75〜600m。クリックで印（窓で保存）。</li></ul>
    <h3>サイドビュー・海面</h3>
    <ul><li><b>サイドビュー（SV-1）</b>：左右60mの海底と底近くを帯で映し、真上を通らなくても根や漁礁が見つかります。</li>
    <li><b>鳥山</b>：ベイトが浮くと鳥が集まります（朝が多い）。<b>ナブラ</b>：青物やサワラがベイトを水面で追う水しぶき。<b>潮目</b>：潮が速い時間に瀬の肩や駆け上がりに出る筋。どれも見えると見張りが知らせます。霧の朝は近くしか見えません。</li></ul>`,
  },
  {
    id: 'tide',
    title: '潮と食い',
    body: () => `<p>魚探に反応があっても、食わないことがあります。食いは<b>潮の局面</b>・<b>まずめ</b>（日の出・日の入り前後の薄暗い時間）・<b>水温</b>・<b>時化の翌日</b>で変わります。潮の局面は港の予報（潮流）と海の上の潮の流れで読めます。海の上では、上の帯の小さなグラフで今日の潮が見えます。黄色の線が今。棒が低い所が潮止まり、棒が伸びていく所が動き出しです。</p>${tideFigure()}
    ${feedingTable()}
    <p><b>通説どおりにいかない日もあります。</b>潮止まりに食う日、潮が動いても食わない日、何をしても食う日。仲間の話（「潮が動き出したら急に食った」など）や自分の日誌で、その日の海を読んでください。</p>
    <p>同じ漁法で腕前が上がると（ふつうはLv3〜。やさしいは Lv1 から、きびしいは Lv5 から）、海の上で「反応はあるのに当たりが遠い」「食いが立ってきた」と<b>漁師の勘</b>が働きます。ふつうの Lv5 から（きびしいは Lv8 から）は、潮時表からその理由の見当も付きます。</p>`,
  },
  {
    id: 'face',
    title: '瀬と潮（潮表）',
    body: () => `<p>潮が瀬や大きな根にぶつかると、流れは斜面を駆け上がり、運ばれてきたプランクトンがその面に溜まります。それを食べにイワシやアジが集まり、さらにそれを追ってブリ・ヒラマサ・カンパチなどの大型魚が付きます。この、潮が当たる側を<b>潮表（しおおもて）</b>と言います。</p>
    ${faceFigure()}
    <ul><li>この海では、上げ潮は<b>北東へ</b>、下げ潮は<b>南西へ</b>流れます。北東へ流れる時は瀬の<b>南西側</b>、南西へ流れる時は<b>北東側</b>が潮表です。</li>
    <li>潮が止まると、群れは瀬の上に散ってまとまりがなくなり、潮が変わると反対の面へ移ります。昨日の話の場所が今日の同じ時刻に当たるとは限りません。<b>潮の向き</b>で考えてください。</li>
    <li>海の上の上段の「潮」に、今の流れる向き・速さ・局面が出ます。港の予報には、帰港までの潮流の移り変わりが出ます。</li>
    <li>小潮や長潮で流れが弱い日は、魚の寄り方も弱く、瀬の上に広がりがちです。</li>
    <li>根魚（カサゴ・ハタ類・クエ）は岩の穴や陰から大きくは動きません。</li></ul>
    <h3>青物の狙い方（泳がせ・ジギング）</h3>
    <ol><li>朝のうちに一本釣りでアジを数尾（泳がせのエサ）。</li>
    <li>瀬や大きな根の<b>潮表</b>へ。魚探でベイトの団子と、その下の太い「へ」の字の反応を探す。ソナーがあれば広く探せる。</li>
    <li>反応の真上か少し潮上で止めて操業開始。漁法を泳がせ・ジギングにすると、パネルに今の状況（潮表か・潮が動いているか・反応があるか・止まっているか）が出る。</li>
    <li>潮が動いている間に粘る。潮止まりは食いが落ちるので、その間にアジを釣り足しておく。</li></ol>`,
  },
  {
    id: 'season',
    title: '季節と旬',
    body: () => `<p>1年は${YEAR_DAYS}日、季節は海に合わせて<b>春＝4〜6月・夏＝7〜9月・秋＝10〜12月・冬＝1〜3月</b>（各${SEASON_DAYS}日。季節の長さは新しく始めるときに選べます）。ゲームの1日は暦の約${Math.round(365 / YEAR_DAYS)}日に当たります。港の<b>季節の札</b>に日付・水温・日の出と日の入り・旬の魚が出ます。</p>${tempFigure()}
    <ul><li>出港は日の出の1時間前、14時に帰港を始めます（13時に知らせ）。夏は出港が早く、冬は遅い1日です。夕まずめを狙うなら、夕方から出るイカ釣りの日になります。</li>
    <li>冬は北西の季節風で荒れる日が多く、夏の終わりには台風のうねり、春は朝霧。荒れても出られますが、流されやすく作業が遅くなります。休むのは自由です。</li></ul>
    <h3>旬の目安</h3>${seasonTable()}`,
  },
  {
    id: 'grounds',
    title: '海域と漁場',
    body: () => `<p>海は<b>東西24km・南北36km</b>。港は南の岸にあり、北へ行くほど遠く深くなります。遠い場所ほど人が少なく魚影が濃いと言われますが、燃料も時間もかかります（中型漁船の全速で、七つ曽根まで片道1時間ほど）。小型和船（二級小型船舶の区域）は岸から約9kmまで行けます。沖の瀬・灘の曽根・西の大瀬・東の漁礁群も、その中です。岸沿いなら東西どこへでも行けます（9kmより沖は中型漁船で）。</p>
    <div class="table-wrap"><table class="data"><tr><th>場所</th><th>春</th><th>夏</th><th>秋</th><th>冬</th><th>ひとこと</th></tr>
    <tr><td>七つ曽根</td><td>ヒラマサ・マダイ</td><td>イサキ・カンパチ</td><td>ブリ・アジの大群</td><td>寒ブリ・ヒラマサ</td><td>いちばんの大場所。長さ9km余りの瀬の連なり。遠く、潮が速い</td></tr>
    <tr><td>沖の大島</td><td>ヒラマサ・マダイ</td><td>イサキ・アカハタ</td><td>ブリ・アジ</td><td>寒ブリ・クエ</td><td>島回りの瀬と磯</td></tr>
    <tr><td>北の端の瀬</td><td>ヒラマサ</td><td>少ない</td><td>ブリ</td><td>寒ブリ</td><td>いちばん遠い</td></tr>
    <tr><td>北東の深場</td><td>ケンサキ</td><td>ケンサキ</td><td>アカアマダイ</td><td>ヤリイカ</td><td>イカの夜漁。深い溝</td></tr>
    <tr><td>西の漁礁</td><td>アジ・マダイ</td><td>イサキ・アジ</td><td>アジ・マダイ</td><td>カサゴ</td><td>港の西3km。水深40mの砂地に漁礁が6つ。魚探で1つずつ探す。小型和船で行ける</td></tr>
    <tr><td>黒瀬</td><td>アジ・ヒラマサ</td><td>イサキ・アカハタ</td><td>ブリ・ヒラマサ</td><td>ブリ・カサゴ</td><td>西の岬の沖。40mから18mまで立ち上がる、潮通しのいい瀬。小型和船で行ける</td></tr>
    <tr><td>二子瀬</td><td>アジ・ヒラマサ</td><td>イサキ・カンパチ</td><td>ブリ・アジ</td><td>ブリ・アラ</td><td>港の東4km。60mの深みに立つ瀬で、魚探で見ると頭が2つある。小型和船で行ける</td></tr>
    <tr><td>東の砂場</td><td>マダイ・シロアマダイ</td><td>シロアマダイ</td><td>マダイ・シロアマダイ</td><td>シロアマダイ</td><td>東の浜の沖の砂地。延縄向き。小型和船で行ける</td></tr>
    <tr><td>東の深み</td><td>アカアマダイ</td><td>ケンサキ（夜）</td><td>アカアマダイ</td><td>アカアマダイ・ヤリイカ（夜）</td><td>湾の東の70mの泥底。延縄と、イカの夜漁。小型和船で行ける</td></tr>
    <tr><td>烏帽子瀬</td><td>アジ・ヒラマサ</td><td>イサキ・アカハタ</td><td>ブリ・ヒラマサ</td><td>ブリ・クエ</td><td>東の岬の沖の尖った瀬。頂上20m。港から6km。小型和船で行ける</td></tr>
    <tr><td>松原沖</td><td>マダイ・アジ</td><td>アジ・ケンサキ（夜）</td><td>マダイ・アジ</td><td>カサゴ</td><td>東の岬を回った先、港から8〜9km。こぼれ瀬が点々とある。遠いぶん魚は濃い。小型和船で行ける</td></tr>
    <tr><td>沖の瀬</td><td>イサキ・マダイ</td><td>アジ・マダイ</td><td>アジ・イサキ</td><td>アジ・マダイ</td><td>港から約4km。群れが大きく大型が多いと言われる。小型和船で行ける</td></tr>
    <tr><td>灘の曽根</td><td>マダイ</td><td>マダイ・アジ</td><td>アジ・マダイ</td><td>マダイ・ヤリイカ</td><td>港の北東約7kmの浅い曽根。マダイが広く付く。小型和船で行ける</td></tr>
    <tr><td>辰の瀬</td><td>アジ・ヒラマサ</td><td>イサキ</td><td>アジの大群・ブリ</td><td>ブリ・根の大物</td><td>港の北東約7km。水深80mから27mまで立つ大きな瀬。小型和船で行ける</td></tr>
    <tr><td>沖の大型魚礁</td><td>マダイ・イサキ</td><td>イサキ・アジ</td><td>アジ・マダイ</td><td>カサゴ・アラ</td><td>港の北約5km。水深80mの砂地に大型の漁礁が8基。魚探で1基ずつ探す。小型和船で行ける</td></tr>
    <tr><td>西の大瀬</td><td>アジ・マダイ</td><td>マダイ・カサゴ</td><td>マダイ・カサゴ</td><td>カサゴ・アジ</td><td>港から約8km。水深80mから25mまで立ち上がる大きな瀬。片道は遠いが小型和船で行ける</td></tr>
    <tr><td>南西の浅瀬</td><td>カサゴ</td><td>アカハタ・キジハタ</td><td>カサゴ</td><td>少ない</td><td>浅い岩礁の根魚。港から近い</td></tr>
    <tr><td>東の漁礁群</td><td>マダイ・イサキ</td><td>イサキ・キジハタ</td><td>マダイ</td><td>カサゴ</td><td>港から東へ約9km。人工漁礁の団地。漁礁ごとに当たり外れ。小型和船で行ける</td></tr>
    <tr><td>中央の漁礁群</td><td>マダイ</td><td>マダイ</td><td>アラ・クエ</td><td>アラ・クエ</td><td>深い漁礁の大物</td></tr>
    <tr><td>大瀬戸・北瀬戸</td><td>ヒラマサ・アジ</td><td>アジ・イサキ</td><td>ブリ・アジ</td><td>ブリ・ヒラマサ</td><td>島と島の間の瀬戸。潮が速く、船も流される</td></tr>
    <tr><td>東の大島</td><td>マダイ・アジ</td><td>イサキ・ケンサキ（夜）</td><td>マダイ・アジ</td><td>カサゴ・根の大物</td><td>島のまわりは30〜60mの岩の多い台地</td></tr>
    <tr><td>灘の谷</td><td>ヤリイカ</td><td>ケンサキ</td><td>アカアマダイ</td><td>ヤリイカ・アカアマダイ</td><td>谷底150m以上の深い谷。イカの夜漁</td></tr>
    <tr><td>堆（一の堆・二の堆・西の堆・北東の曽根）</td><td>ヒラマサ・アジ</td><td>アジ・イサキ</td><td>ブリ・アジ</td><td>寒ブリ</td><td>沖の台地の上の高まり。潮が当たる側にベイトと青物が付く</td></tr></table></div>
    <p><b>当たり日</b>：小型和船で行ける瀬や漁礁には、季節によって魚が湧く日が3日ほど続くことがあります（どこがいつ当たるかは決まっていません）。港で源さんが「知り合いの話」として教えてくれることがあります。聞いたら早めに行くのがコツです。</p>
    <ul><li><b>島の列と瀬戸</b>：海の西の端には南から北へ島が並び（西の大島・中の島・北の小島）、島の間が大瀬戸と北瀬戸。東には壱岐に当たる東の大島があります。</li>
    <li><b>台地と谷</b>：島のまわりは岩の多い浅い台地、海の真ん中には灘の谷という深い谷が曲がりくねって沖へ延びます。谷底は150mを超えます。</li>
    <li><b>堆と棚の縁</b>：沖には堆（水深50〜80mの高まり）が点々とあり、海の西の端（西沖）は急に深くなる棚の縁です。潮目ができ、回遊魚が通ります。</li></ul>
    <ul><li><b>沖の旨味と、日による当たり外れ</b>：港から遠い沖の漁場は、ふつうの日は群れが大きく、大きい魚が多いので、燃料と時間をかけて行く値打ちがあります。ただし<b>日によって「沖が当たる日」「近海が当たる日」「並の日」</b>があり、風の強い日は沖が落ちます。近海のほうがよく釣れる日もあります。</li>
    <li>8日目から港で話をしてくれる<b>荒木船長</b>は、中型漁船で遠い漁場を日替わりで回り、釣果と一緒に「昨日は沖と近場のどちらが当たったか」を教えてくれます。無線でも入ります。小型和船は近海だけなので、沖の話は中型漁船に替えるときの目安になります。</li></ul>
    <p><b>これは傾向であって決まりではありません。</b>自然が相手なので、いつもの魚がいない日もあれば、季節外れの魚が来る日もあります。仲間の話や自分の記録と、今日の海（潮・水温・魚探）で決めてください。</p>`,
  },
  methodChapter('handline', 'マアジ・イサキ・マサバ', '瀬・根の周り、反応のある所', ['魚探で群れの反応を探す。', '反応の少し潮上で止める（レバーを中立）。', '操業開始（Space）。タナは魚探の反応に自動で合わせ、掛かったら回収・取り込み。ベイトの層の下のアジを狙うときは「棚」の行で「反応」を選び、魚探のアジの反応を押す。', '流されて反応から外れたら流し直し（R）。'], ['アジは潮止まりにはほとんど食わない。潮が動き出す時間を狙う。', 'サバの層にタナが合うとサバばかり掛かる（安い）。', '中型漁船は竿が2本。電動リールは深いタナで速い。']),
  methodChapter('negyo', 'カサゴ・キジハタ・アカハタ・オオモンハタ・アラ・クエ', '根・漁礁・こぼれ瀬の真上（ピンポイント）', ['魚探・サイドビュー・ソナー・水深図で根や漁礁を見つけ、印を付ける。', '真上か少し潮上で止めて操業開始。オモリは底から少し上を自動で保つ。', '根から外れたら流し直し。'], ['潮が緩む・止まる時間が釣りやすい（大潮は難しい）。', '根掛かりで仕掛けを付け直す時間が取られる（腕前で減る）。', 'アカハタは浅い根、アラは大きな根。', 'クエは大きな根や瀬の岩の穴に少しだけいる大物。夕方によく出る。細い根魚の仕掛けでは、掛かっても根に潜られて切られることが多い（泳がせの方が獲りやすい）。']),
  methodChapter('oyogase', 'ブリ・ヒラマサ・カンパチ・クエ', '瀬・根の潮表、ベイトの反応の下', ['<b>まず一本釣りでアジを釣る</b>（魚倉のアジが活きエサになる）。', '漁法を泳がせ（T）にすると、パネルに手順が出る（潮表か・潮が動いているか・反応・停船）。', '瀬や大きな根の潮表（潮が当たる側）で、ベイトの団子の下や横に太い「へ」の字が出る所で止めて操業開始（「瀬と潮」の章）。', 'アジを1尾ずつ針に付けて泳がせ、弱ったら自動で替える。掛かるとやり取りしてから巻き上げ。'], ['表層にベイトがいて曳縄に食わない日は、青物が下にいて表層の疑似餌を追わないことがある。そんな日こそ泳がせ（またはジギング）。', '朝夕のまずめ、潮が動き出す時間が良い。潮止まりは渋い。', '活きアジがベイトの層で止まってしまうときは「棚」の行で「底から 3m」などを選ぶと、底近くの青物を狙える（「上から」は深さを決める）。', '大きな根の近くでは、まれにクエが食う（根に潜られて切られることもある）。']),
  methodChapter('jigging', '青物・サワラ・ヨコワ・マダイ・根の大物（サバも）', 'ベイトや青物の反応の上、根・瀬の周り', [`港の装備で${esc(EQUIPMENT.rod_jg1.name)}（「ふつう」で${money(EQUIPMENT.rod_jg1.price)}）を竿立てに付ける。`, '反応の上や根の周りで止めて操業開始。', 'ジグを底まで落とし、反応の少し上（または底から18m）までしゃくり上げてはまた落とす（自動）。'], [`根の上ではジグが根掛かりして失くすことがある（「ふつう」で1個${money(EQUIPMENT.rod_jg1.rod.jigPrice)}、帰港時に精算）。`, '活きエサが要らない分、泳がせより食いは劣る。サバの群れの中ではサバばかり。']),
  methodChapter('troll', 'サワラ・シイラ・ヨコワ', '沖・駆け上がり・潮目（シイラは夏の潮目）', ['曳縄具を付ける（船尾）。', '海図を拡大して群れがいそうな所を通る航路をタップ。', '操業開始（Space）。決めた航路を往復しながら自動で曳き、掛かった魚を取り込む。'], ['自動航行は決めた航路を走るだけで、魚を探しには行かない。', 'ベイトはいるのに食わないときは、20分ほどで泳がせ・ジギングを勧められる。']),
  methodChapter('longline', 'マダイ・アカアマダイ・シロアマダイ', '平場や駆け上がりの底（アマダイは砂泥・魚探に映らない）', ['延縄具を付ける。張る向きは今の向きか、海図で経由点を指定。', '操業開始で投縄。浸けている間は自由に動ける（他の漁もできる）。', '揚げ縄（L）。ブイから離れていれば移動補助で向かう。'], [`縄は装備画面で買い足せて、最大${LONGLINE_LINES.max}本（「ふつう」で1本${money(LONGLINE_LINES.extraPrice)}）。別々の場所に張り、揚げるときは番号を選べる。帰港時はすべて揚げる。`, '餌は時間とともに弱る。浸けて1時間前後が目安。', 'アマダイは巣穴にいて魚探に映らないので、仲間の話や自分の記録で場所を覚える。']),
  methodChapter('otoshikomi', 'ブリ・ヒラマサ・カンパチ・マダイ・ハタ類・クエ', '瀬・根の潮表、ベイト（イワシ・アジ・サバ）の反応の上', ['魚探でベイトの反応を探し、その上で止めて操業開始（落とし込みは T で選ぶ。道具は一本釣りのリールのまま）。', 'サビキをベイトの層まで落とし、ベイトが掛かるのを待つ（自動）。反応が濃く、底から立ち上がる柱はよく付く。薄い反応・散った反応・食い気のない時間は、映っていても付かないことがある（潮が速いほど付きやすい）。', 'ベイトが掛かったら、そのまま底近くまで落として大物を待つ。ベイトが付いても、下に食う魚がいなければ当たらない。潮が動く時合に当たりが増える。エサが弱ったら上げて掛け直す。', '掛かるとやり取りしてから巻き上げ。竿は付けたリールの数だけ出る（小型和船2本・中型漁船4本。自動釣り機は使わない）。'], ['玄界灘では秋から冬が盛期（ベイトの多い時期）。', '根の近くで大物が掛かると、根に入られて切られることがある。', 'ベイトの反応がなければ何も始まらない。鳥山・ソナー・仲間の話でベイトを探す。', '<b>ベイトの形で釣れ方が違う。</b>底から縦に立ち上がる「柱」の反応がいちばん釣れる（柱の足元に大物が待つ）。底に押し付けられた帯は潮が速い印で、そこそこ。中層の塊は普通。朝夕の表層の薄い帯や、夜に散ったベイトは掛かりにくく、大物も付きにくい。', '指定の層にベイトが居ないとき、魚探でいちばん強いのが大物の反応だと、自動の棚はそちらへ寄ってしまう。ベイトの反応を押して「反応」で合わせる（「棚」の行）。']),
  methodChapter('ika', 'ケンサキイカ（初夏〜秋）・ヤリイカ（冬〜春）', '沖の深い所', ['集魚灯を屋根に付けると、港で「夕方から出る」を選べる（日没の20分前に出港し、日没の8時間後・遅くとも翌3時までに帰港）。', '沖の深い所で止めて操業開始。パラアンカーを入れ、灯でイカを船の下に寄せる。', '暗くなるほど寄ってくる。イカ角を自動でシャクる。'], ['暗くなってからが勝負。灯に寄るイカは夜が更けるほど増える。', '中型漁船なら船首の竿受けに自動釣り機を付けると、イカ角の仕掛けが増える（手が要らない）。', '集魚灯は2種類。LED集魚灯 LD-1 は燃料が要らない。メタハラ集魚灯 MH-4 は明るく遠くまで届くが、点けている間は1時間ごとに燃料代がかかる（魚倉の大きい中型漁船向き）。']),
  {
    id: 'info',
    title: '仲間の話と候補',
    body: () => `<p>港では毎朝、漁法ごとの仲間（${Object.values(PEERS).map((p) => esc(p.name)).join('・')}）の話が聞けます。海の上では無線も入ります。</p>
    <ul><li>「水揚げ」「反応なし」は本人が確かめたこと、「魚探の反応」「目撃」は見たもの（魚種は見立て）。予想・見立て・経験則は別に書いてあります。</li>
    <li>時刻は<b>観測した時刻</b>で、今の魚の位置ではありません。古い話ほど当てになりません。又聞きは同じ話として数えます。</li>
    <li>候補（A〜D）は、自分が聞いた話・自分の記録・今日の予報だけから作っています。候補以外へ行くのも自由です。</li></ul>`,
  },
  {
    id: 'money',
    title: 'お金と船',
    body: () => `<ul><li><b>難易度</b>（始めるときに選ぶ・あとから変えられない）：やさしい・ふつう・きびしい。違うのは魚の値段・経費・装備や船の値段・始めの資金だけで、海と魚は同じです。</li>
    <li><b>相場</b>：魚の値段は日ごとに動きます。旬で量の多い魚は安く、少ない魚や時化の翌日は高め。港の「相場と注文」で昨日の値段が見られます。値段は市場全体の水揚げで決まり、自分の船の量ではほとんど動きません。</li>
    <li><b>注文</b>：毎朝、仲買さんや料理屋さんから「○○を何kg、何日までに」の注文が出ます。受けると、その量までは上乗せの値段で買い取られます。同時に${ORDERS.maxActive}件まで。間に合わなくても罰はありません。</li>
    <li><b>図鑑と大物記録</b>（港の「図鑑」）：獲った魚と、いちばん大きい1尾。魚は1尾ずつ重さが違い、まれに大物がいます。</li>
    <li><b>1年の振り返り</b>：60日ごと（新しい年の最初の朝）に、その年の稼ぎ・季節ごとの成績・よく獲れた魚・大物を前の年と比べて見せます。「収支」からいつでも見返せます。ゲームに終わりはありません。</li>
    <li>帰港すると魚を売り、氷・餌の定額・燃料（走った距離）・甲板員の日当・失くしたジグの代金を払います。「収支」で日ごと・漁法ごとの稼ぎが見られます。</li>
    <li>装備は港の「装備」で買って取り付けます。外した装備は倉庫に残り、売ることもできます。</li>
    <li>船は「船の買い替え」で新艇・中古艇を選べます（今の船は下取り）。小型和船は岸から約9kmまで（二級小型船舶の区域）。中型漁船は魚倉が大きく、9kmより沖から海の北の端まで、海域のどこへでも行けます（七つ曽根まで全速で片道45分ほど）。</li>
    <li>資金が足りなくても出漁はできます（払えない分は免除）。</li></ul>`,
  },
  {
    id: 'save',
    title: '保存',
    body: () => `<p>帰港して水揚げしたとき・装備を買ったとき・港で話を聞いたときに自動で保存します。海の上でも数秒ごとに途中経過を保存し、ページを閉じても次に開くと海の上から続けられます（同じ端末・同じブラウザ）。別の端末へ移すときは「セーブ管理」の「セーブをコピー」「貼り付けて読み込む」。</p>`,
  },
  {
    id: 'keys',
    title: '操作一覧',
    body: () => `<ul><li><b>W・S</b> レバー（前進↑・後進↓）、<b>A・D</b> 舵（押している間）</li>
    <li><b>Space</b> 操業開始／回収、<b>R</b> 流し直し、<b>T</b> 漁法の切替、<b>H</b> 帰港、<b>L</b> 揚げ縄、<b>[</b> <b>]</b>（または <b>Q</b> <b>E</b>）棚を1m浅く／深く（一本釣り・泳がせ・落とし込み）</li>
    <li><b>C</b> 海図の拡大、<b>G</b> 航路で移動、<b>X</b> 航路を消す、<b>M</b> 印、<b>K</b> 印の一覧</li>
    <li><b>F</b> 魚探（<b>4 5</b> 感度、<b>6</b> 拡大、<b>7</b> 周波数、<b>8 9</b> レンジ、<b>0</b> レンジ自動。魚探の上のホイールも感度）、<b>O</b> ソナー（<b>, .</b> 距離、<b>Y U</b> 俯角を浅く／深く、<b>J</b> 刻み、上のホイールで俯角）、<b>1・2・3</b> 時間の早さ、<b>P</b> 一時停止、<b>N</b> 音</li>
    <li><b>スマホ</b>：画面のボタンで同じ操作。横持ちでは海図・魚探・ソナーが並び、レバーは右端、あまり使わないボタンは「その他」。「海を見る」で海の見え方に切り替え。</li>
    <li><b>全画面</b>：海の上の「全画面」（横持ちでは「その他」の中）、港・タイトルの「全画面」で、ブラウザのアドレスバーなどを隠せます。iPhone の Safari ではページから全画面にできないので、共有ボタン→「ホーム画面に追加」から開いてください。</li></ul>`,
  },
];

/** Which chapter fits what the player is doing now. */
export function chapterFor({ atSea = false, method = null } = {}) {
  if (atSea && method && MANUAL_CHAPTERS.some((c) => c.id === method)) return method;
  return atSea ? 'sounder' : 'start';
}

/** The manual as HTML: the chapter list and the open chapter. */
export function manualHtml(chapterId = 'start') {
  const ch = MANUAL_CHAPTERS.find((c) => c.id === chapterId) || MANUAL_CHAPTERS[0];
  const i = MANUAL_CHAPTERS.indexOf(ch);
  const prev = MANUAL_CHAPTERS[i - 1];
  const next = MANUAL_CHAPTERS[i + 1];
  const toc = MANUAL_CHAPTERS.map((c) => `<button type="button" class="toc-item${c === ch ? ' on' : ''}" data-act="manual" data-chapter="${c.id}">${esc(c.title)}</button>`).join('');
  return `<div class="card manual"><div class="manual-head"><h2>手引き <small>${i + 1}/${MANUAL_CHAPTERS.length}</small></h2><button type="button" class="btn small" data-act="closeModal">閉じる</button></div>
    <nav class="manual-toc" aria-label="章">${toc}</nav>
    <article class="manual-body" data-chapter="${ch.id}"><h2>${esc(ch.title)}</h2>${ch.body()}</article>
    <div class="actions manual-nav">${prev ? `<button type="button" class="btn small" data-act="manual" data-chapter="${prev.id}">← ${esc(prev.title)}</button>` : ''}${next ? `<button type="button" class="btn small" data-act="manual" data-chapter="${next.id}">${esc(next.title)} →</button>` : ''}<button type="button" class="btn small" data-act="guideReset">はじめての案内をもう一度出す</button></div></div>`;
}
