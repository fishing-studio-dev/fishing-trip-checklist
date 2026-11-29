// 魚探の映り方の例（手引き用）: fixed example passes over one kind of fish each,
// drawn with the game's own sounder. Each runs in its own little world (not
// the player's sea, not the voyage RNG), so the pictures are the same every
// time. They show the general look; at sea the same fish can look different.
import { createWorld } from '../core/world.js';
import { createObservation, pingColumn, pushColumn } from '../core/sounder.js';
import { TIDE_PERIOD } from '../core/data.js';

const CALM = { tideAmp: 0, windSpeed: 0, waterTemp: 20 };

// Where the examples are fished: a mid-depth flat (41 m), a deep flat (65 m), a shallow one (15 m) and a 25 m patch.
const MID = { x: 1155, y: 1700 };
const DEEP = { x: 1100, y: 3500 };
const SHALLOW = { x: 1100, y: 500 };
const PATCH = { x: 1000, y: 900 };
const at = (p, dx = 0) => ({ x: p.x + dx, y: p.y });
const bait = (shape, extra = {}) => ({ id: 'B', species: 'iwashi', a: { x: 0, y: 0 }, counts: { s: 1200, m: 1200, l: 600 }, sigmaH: 30, sigmaZ: 2.2, shapeOverride: shape, activityOverride: 1, orbitR: 0, noiseSeed: 5, ...extra });
const buri = (n, extra = {}) => ({ id: 'Y', species: 'buri', a: { x: 0, y: 0 }, counts: { s: 0, m: n, l: Math.ceil(n / 2) }, sigmaH: 25, sigmaZ: 3, activityOverride: 1, orbitR: 0, ...extra });
const at0 = (sch, p) => ({ ...sch, a: { ...p } });

export const ECHO_EXAMPLES = [
  {
    id: 'aji_run',
    group: 'アジ・小魚',
    title: 'アジ（潮が効いているとき）',
    text: '底から1〜2mに、濃い帯のような反応がべったり付く。潮が効いて食いが立つと、群れは底に押し付けられて締まる。',
    at: { x: 1155, y: 1700 },
    schools: [{ id: 'A', species: 'aji', a: { x: 1290, y: 1700 }, counts: { s: 60, m: 200, l: 60 }, sigmaH: 22, sigmaZ: 1.2, fixedOffBottom: 1.6, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'aji_slack',
    group: 'アジ・小魚',
    title: 'アジ（潮が止まっているとき）',
    text: '同じアジでも、潮が止まると底から浮いて、ふわっと広がった雲のような反応になる。反応ははっきり出ているのに、ほとんど食わないことが多い。',
    at: { x: 1155, y: 1700 },
    schools: [{ id: 'A', species: 'aji', a: { x: 1290, y: 1700 }, counts: { s: 60, m: 200, l: 60 }, sigmaH: 26, sigmaZ: 3.2, fixedOffBottom: 5, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'isaki',
    group: 'アジ・小魚',
    title: 'イサキ（高い根の上）',
    text: '根や瀬のてっぺんの上に、縦に伸びた柱のような反応が立つ。朝夕は特に高く浮く。',
    at: { x: 1365, y: 2200 },
    schools: [{ id: 'I', species: 'isaki', a: { x: 1500, y: 2200 }, counts: { s: 60, m: 160, l: 40 }, sigmaH: 12, sigmaZ: 3.5, fixedOffBottom: 7, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'masaba',
    group: 'アジ・小魚',
    title: 'サバ（中層の大群）',
    text: '中層に横に長い帯が続く。数は多いが一尾一尾の反射は弱く、濃さの割に色は薄め。群れごと速く動く。',
    at: { x: 1155, y: 1700 },
    schools: [{ id: 'S', species: 'masaba', a: { x: 1290, y: 1700 }, counts: { s: 400, m: 1200, l: 300 }, sigmaH: 70, sigmaZ: 2.2, depthFrac: 0.45, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'madai',
    group: '底の魚',
    title: 'マダイ（底近くに点々）',
    text: '底のすぐ上に、一尾ずつの「へ」の字（山形）が点々と出る。魚の大きさではなく、ビームの中にいる時間で山の長さが変わる。',
    at: { x: 1155, y: 1700 },
    schools: [{ id: 'M', species: 'madai', a: { x: 1290, y: 1700 }, counts: { s: 6, m: 14, l: 4 }, sigmaH: 35, sigmaZ: 0.8, fixedOffBottom: 2.2, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'bait',
    group: 'ベイトと青物',
    title: 'ベイト（イワシ・追われていない）',
    text: '中層〜表層に、形の整った濃い団子。中まで濃さがそろっている。',
    at: { x: 1155, y: 1700 },
    schools: [{ id: 'B', species: 'iwashi', a: { x: 1290, y: 1700 }, counts: { s: 2000, m: 2000, l: 1000 }, sigmaH: 18, sigmaZ: 2.2, fixedDepth: 12, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'bait_blue',
    group: 'ベイトと青物',
    title: 'ベイトと青物（追われている）',
    text: 'ベイトの団子が崩れて穴が開き、まだらになる。その下や横に、太い「へ」の字や斜めの線が出たら、ブリ・ヒラマサなどが付いている。泳がせ釣りの狙い目。',
    at: { x: 1155, y: 1700 },
    schools: [
      { id: 'B', species: 'iwashi', a: { x: 1290, y: 1700 }, counts: { s: 2000, m: 2000, l: 1000 }, sigmaH: 20, sigmaZ: 2.2, fixedDepth: 12, activityOverride: 1, orbitR: 0 },
      { id: 'Y', species: 'buri', a: { x: 1295, y: 1700 }, counts: { s: 3, m: 6, l: 3 }, sigmaH: 18, sigmaZ: 3, depthFrac: 0.45, activityOverride: 1, orbitR: 0 },
    ],
  },
  {
    id: 'squid',
    group: 'イカ',
    title: 'イカ（夜・集魚灯の下）',
    text: '薄い青や緑の点が散らばる。イカは浮き袋がないので反射が弱く、たくさんいても色は薄い。',
    at: { x: 485, y: 2650 },
    t: 21 * 3600,
    schools: [{ id: 'K', species: 'kensaki', a: { x: 620, y: 2650 }, counts: { s: 150, m: 300, l: 80 }, sigmaH: 90, sigmaZ: 4, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'reef',
    group: '底の魚',
    title: '根魚（根・漁礁の上）',
    text: '底の凸凹にくっついて、底の線とほとんど見分けがつかない。魚探では「根があること」で探し、根魚そのものはあまり映らない。',
    at: { x: 1165, y: 1050 },
    schools: [
      { id: 'R1', species: 'kasago', a: { x: 1300, y: 1050 }, counts: { s: 4, m: 8, l: 3 }, sigmaH: 12, sigmaZ: 1, activityOverride: 1, orbitR: 0 },
      { id: 'R2', species: 'kijihata', a: { x: 1300, y: 1050 }, counts: { s: 2, m: 3, l: 1 }, sigmaH: 12, sigmaZ: 1, activityOverride: 1, orbitR: 0 },
    ],
  },
  // ---- 第4期: ベイトの形（落とし込みで釣れる反応・釣れにくい反応） ----
  {
    id: 'bait_column',
    group: 'ベイトと青物',
    title: 'ベイト：底から立ち上がる柱（落とし込みで釣れる）',
    text: '底の線から切れずに、縦に長く立ち上がる反応。瀬に潮が当たって、ベイトが斜面に沿って湧き上がっているときの形。柱の足元（底の近く）には、ブリなどの大物が待っている（この図では描いていない）。落とし込みでいちばん釣れる。',
    at: at(MID), t: 9 * 3600,
    schools: [at0(bait('column'), at(MID, 135))],
  },
  {
    id: 'bait_pressed',
    group: 'ベイトと青物',
    title: 'ベイト：底に押し付けられた帯（潮が速い）',
    text: '潮が速すぎて、ベイトが底にべったり押し付けられ、底の線の上に薄く張り付く。大物はそのすぐ上。掛かりはそこそこ。潮が緩むと柱や塊に戻る。',
    at: at(MID), t: 9 * 3600,
    schools: [at0(bait('pressed'), at(MID, 135))],
  },
  {
    id: 'bait_band',
    group: 'ベイトと青物',
    title: 'ベイト：表層の薄い帯（落とし込みでは釣れにくい）',
    text: '朝夕のまずめに、表層だけに薄い帯が出る。底に届かないので、大物は表層のルアーを追うことがあっても、落とし込みの仕掛けには付きにくい。',
    at: at(MID), t: 6.4 * 3600,
    schools: [at0(bait('band'), at(MID, 135))],
  },
  {
    id: 'bait_scatter',
    group: 'ベイトと青物',
    title: 'ベイト：夜に散ったベイト',
    text: '暗くなると群れがほどけ、薄く広く散らばる。反応は弱く、どこに仕掛けを入れるか決めにくい。昼の団子と見分けて、期待しすぎない。',
    at: at(MID), t: 22 * 3600,
    schools: [at0(bait('scatter', { counts: { s: 100, m: 100, l: 50 } }), at(MID, 135))],
  },
  {
    id: 'bait_hole',
    group: 'ベイトと青物',
    title: 'ベイトに突っ込む青物（団子に穴が開く）',
    text: '濃かった団子の真ん中に穴が開き、まだらになる。青物が下から突き上げたところ。穴の縁に太い線が走る。泳がせ・落とし込みの食いが立つ瞬間。',
    at: at(MID), t: 9 * 3600,
    schools: [
      at0(bait('cloud', { sigmaH: 20, fixedDepth: 12, counts: { s: 2000, m: 2000, l: 1000 } }), at(MID, 135)),
      at0(buri(6, { sigmaH: 14, sigmaZ: 4, depthFrac: 0.35 }), at(MID, 130)),
    ],
  },
  // ---- 水そのもの（魚がいなくても映るもの） ----
  {
    id: 'dsl_day',
    group: '水の映り',
    title: '昼のプランクトンの層',
    text: '魚はいないのに、中層に薄くぼんやりした帯が出る。プランクトンとそれを食う小さな生き物の層で、昼は光を避けて深いところ（水深の7割ほど）にいる。魚の反応と間違えない。',
    at: at(DEEP), t: 12 * 3600,
    schools: [],
  },
  {
    id: 'dsl_night',
    group: '水の映り',
    title: '夜に浮いたプランクトンの層',
    text: '同じ場所の夜。同じ帯が浅いところ（水深18m前後）まで上がってくる。これを追うベイトや、さらにそれを狙う魚も浅く上がるので、夜は浅い棚から探す。',
    at: at(DEEP), t: 23 * 3600,
    schools: [],
  },
  {
    id: 'thermo',
    group: '水の映り',
    title: '夏の水温躍層',
    text: '水深22mあたりに、ごく細い横線が1本走る。暖かい水と冷たい水の境目。アジやベイトは、この線の下に溜まったり、線に沿って並んだりしやすい。',
    day: 20, at: at(DEEP), t: 9 * 3600,
    schools: [{ id: 'A', species: 'aji', a: at(DEEP, 135), counts: { s: 60, m: 200, l: 60 }, sigmaH: 26, sigmaZ: 1.6, fixedOffBottom: 33, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'double',
    group: '水の映り',
    title: '浅場の二重反射',
    text: '水深15mなのに、30mのところにもう1本、底の線が出る。音が底で跳ね返って、船底でもう一度跳ね返ってきたもの。浅いところだけに出る偽の底で、魚ではない。',
    at: at(SHALLOW), t: 9 * 3600,
    schools: [],
  },
  {
    id: 'bubbles',
    group: '水の映り',
    title: '時化の泡',
    text: '風が強く船が揺れる日は、海面近くから縦の筋のようなノイズが何本も降りてくる。泡が振動子の下を通るため。泡の下の本物の反応（この図ではアジ）は、ちゃんと読み取れる。',
    at: at(PATCH), t: 9 * 3600, cond: { weather: { kind: 'rough', rough: true } },
    schools: [{ id: 'A', species: 'aji', a: at(PATCH, 135), counts: { s: 60, m: 200, l: 60 }, sigmaH: 24, sigmaZ: 1.4, fixedOffBottom: 4, activityOverride: 1, orbitR: 0 }],
  },
  // ---- 魚の見え方いろいろ ----
  {
    id: 'aji_split',
    group: 'アジ・小魚',
    title: '二枚潮で上下に割れたアジ',
    text: '潮が速いと、層ごとに流れの強さが違って、瀬のアジが上下2段に割れる。タナを1つに決め打ちすると、反対の層は外れる。2段のうち濃いほうへ棚を合わせる。',
    at: at(DEEP), t: 9 * 3600,
    cond: { tideAmp: 0.4, highWater: 9 * 3600 - TIDE_PERIOD / 4 },
    schools: [{ id: 'A', species: 'aji', a: at(DEEP, 135), counts: { s: 15, m: 50, l: 15 }, sigmaH: 26, sigmaZ: 1.6, fixedOffBottom: 14, activityOverride: 1, orbitR: 0, holdTo: { id: 'x', x: DEEP.x + 135, y: DEEP.y, face: 0 } }],
  },
  {
    id: 'isaki_top',
    group: 'アジ・小魚',
    title: 'イサキ（朝夕に高く浮いた柱）',
    text: '低い光の時間は、根の上の柱がぐっと高くなる。底の線から離れて、浮き上がったように見える。この時間は棚を浅めに。',
    at: { x: 1365, y: 2200 }, t: 6.3 * 3600,
    schools: [{ id: 'I', species: 'isaki', a: { x: 1500, y: 2200 }, counts: { s: 70, m: 180, l: 50 }, sigmaH: 12, sigmaZ: 3, fixedOffBottom: 17, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'squid_lamp',
    group: 'イカ',
    title: 'イカ（灯に寄って船の下に集まる）',
    text: '夜、集魚灯の下に薄い点がたくさん集まり、帯のようになる。数が増えるほど濃くなるが、色は薄い。灯を消すと散る。',
    at: { x: 485, y: 2650 }, t: 22 * 3600,
    schools: [{ id: 'K', species: 'kensaki', a: { x: 620, y: 2650 }, counts: { s: 300, m: 600, l: 200 }, sigmaH: 30, sigmaZ: 3.5, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'kue_rock',
    group: '底の魚',
    title: 'クエ（大きな根にいる大物）',
    text: '根の岩の凸凹の中に、ひときわ太い1本の線が出る。1尾でも反射が強く、大きいほど山形が太い。数は少ない。根魚釣りか泳がせで狙う。',
    at: { x: 1765, y: 3800 }, t: 9 * 3600,
    schools: [{ id: 'Q', species: 'kue', a: { x: 1900, y: 3800 }, counts: { s: 0, m: 2, l: 2 }, sigmaH: 5, sigmaZ: 1, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'madai_scatter',
    group: '底の魚',
    title: 'マダイ（広い平場に散って付く）',
    text: '広い砂地の底のすぐ上に、「へ」の字が不規則にたくさん散らばる。群れというより点々。大きいほど山が太い。底に沿ってゆっくり流して拾う。',
    at: at(MID), t: 9 * 3600,
    schools: [{ id: 'M', species: 'madai', a: at(MID, 135), counts: { s: 20, m: 50, l: 20 }, sigmaH: 45, sigmaZ: 1.2, fixedOffBottom: 1.6, activityOverride: 1, orbitR: 0 }],
  },
  {
    id: 'sawara_fast',
    group: 'アジ・小魚',
    title: 'サワラ（表層を走る）',
    text: '浅めの層を、斜めに短く横切る太い線が出る。速く泳ぐのでビームに入っている時間が短く、山形が潰れて斜めの線になる。魚探では追いにくい。曳縄で狙う。',
    at: at(MID), t: 9 * 3600,
    schools: [{ id: 'W', species: 'sawara', a: at(MID, 250), b: at(MID, 20), moveStart: 9 * 3600, moveEnd: 9 * 3600 + 180, counts: { s: 0, m: 10, l: 5 }, sigmaH: 10, sigmaZ: 2, fixedDepth: 14, activityOverride: 1, orbitR: 0 }],
  },
];

const cache = new Map();

/** Observation of a 180 s pass at 1.5 m/s (about 3 knots) across the example (360 pings). */
export function exampleObservation(ex, spec) {
  const key = `${ex.id}:${JSON.stringify(spec)}`;
  if (cache.has(key)) return cache.get(key);
  const t0 = ex.t || 9 * 3600;
  const world = createWorld(1, ex.day || 3, t0, { conditions: { ...CALM, ...(ex.cond || {}) }, schools: ex.schools });
  const obs = createObservation();
  for (let i = 0; i < 360; i++) {
    world.time = t0 + i * 0.5;
    pushColumn(obs, pingColumn(world, ex.at.x + i * 0.75, ex.at.y, spec, i));
  }
  cache.set(key, obs);
  return obs;
}
