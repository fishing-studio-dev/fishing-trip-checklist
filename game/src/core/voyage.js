// One voyage at sea: fixed-step simulation of world, boat, sounder and the
// automatic operation (一本釣り, 曳縄 or 延縄), plus the player's commands. The
// player decides where, which method, which route, when to move or stop; the
// repetitive work is automatic.
import { SIM, TIME, PORT, BOATS, EQUIPMENT, METHODS, SPECIES, CREW, LONGLINE_LINES, HUNCH } from './data.js';
import { createWorld, normalizeSchool, schoolCenter, schoolTotal, takeFish, returnFish, tidePhase } from './world.js';
import { createBoatRuntime, stepBoat, autopilotCommand, routeToPort, clearPath } from './boat.js';
import { createObservation, pingColumn, pushColumn, LOW_COLS } from './sounder.js';
import { sideColumn } from './sideview.js';
import { MARK_KINDS, MARK_LIMITS, MARK_CATS, cleanText, newVoyageMark, pushVoyageMark, bearingOf } from './marks.js';
import { surfaceCues, visibleCues, cueDistance } from './surface.js';
import { recordDepth } from './bathy.js';
import { dayTimes } from './calendar.js';
import { createSonar, stepSonar, sonarCommand } from './sonar.js';
import { createOperation, stepOperation, requestStop, inFlightKg } from './fishing.js';
import { createTrollOperation, stepTrollOperation, trollTargetSpeed, validateRoute, defaultRoute, routeLength, trollInFlightKg } from './troll.js';
import {
  createLonglineSet,
  createSetOperation,
  createHaulOperation,
  stepLonglineOperation,
  soakLongline,
  setInWater,
  hookedKg,
  nearestBuoy,
  validateLineRoute,
  longlineTargetSpeed,
  longlineHelmTarget,
} from './longline.js';
import { depthAt, areaNameAt, currentAt, windAt, fmtClock, bottomIsRocky, visibilityAt, compass8 } from './sea.js';
import { HOLDS } from './season.js';
import { levelFromXp } from './progress.js';
import { radioReports, peerName } from './reports.js';
import { logTags } from './knowledge.js';

export const MAX_ROUTE_POINTS = 6;

function emptyHold() {
  const counts = {};
  for (const sp of Object.keys(SPECIES)) counts[sp] = { s: 0, m: 0, l: 0 };
  return { counts, kg: 0, count: 0 };
}

export function createVoyage(profile, opts = {}) {
  const av = profile.activeVoyage;
  if (!av) throw new Error('createVoyage: profile has no active voyage');
  const model = BOATS[profile.boat.model];
  // the day's hours follow the sun (R18): out an hour before sunrise, home by
  // sunset; an evening trip (イカ釣り) leaves an hour before sunset
  const night = !!(opts.night != null ? opts.night : av.night);
  const hours = dayTimes(av.day);
  const world = createWorld(profile.worldSeed, av.day, night ? hours.night.depart : hours.depart, opts.scenario || null);
  const start = opts.start || { x: PORT.dock.x, y: PORT.dock.y + 20, heading: 0 };
  const slot = (id) => (profile.boat.slots[id] ? profile.boat.slots[id].itemId : null);
  const sounderId = slot('helm_sounder');
  // one handline rig per fitted reel (中型漁船 has two stations, and two more at the bow
  // that also take an automatic fishing machine)
  const rigs = model.slots
    .filter((sl) => sl.rig && profile.boat.slots[sl.id] && ['reel', 'machine'].includes(EQUIPMENT[slot(sl.id)].type))
    .map((sl) => ({ slotId: sl.id, label: sl.rig, reelId: slot(sl.id), reel: EQUIPMENT[slot(sl.id)].reel, machine: EQUIPMENT[slot(sl.id)].machine || null }));
  const reelId = rigs[0].reelId;
  const ofType = (type) => model.slots.map((sl) => slot(sl.id)).find((id) => id && EQUIPMENT[id].type === type) || null;
  const trollId = ofType('troll');
  const longlineId = ofType('longline');
  const haulerId = ofType('hauler');
  const sonarId = ofType('sonar');
  const lightsId = ofType('lights');
  const rodId = ofType('rod');
  // the peers' radio calls are in the morning: nobody hears them on an evening trip
  const radio = opts.radio !== undefined ? opts.radio : opts.scenario || night ? [] : radioReports(profile.worldSeed, av.day);
  const v = {
    id: av.id,
    day: av.day,
    tanaPref: {}, // 棚の指定 per method: { mode, value, drop } (第4期)
    world,
    modelId: model.id,
    boat: createBoatRuntime(model, start.x, start.y, start.heading || 0),
    equip: {
      sounderId,
      reelId,
      rigs,
      trollId,
      sounder: EQUIPMENT[sounderId].sounder,
      reel: EQUIPMENT[reelId].reel,
      troll: trollId ? EQUIPMENT[trollId].troll : null,
      longlineId,
      longline: longlineId ? EQUIPMENT[longlineId].longline : null,
      // 延縄の縄（R07）: one with the gear, plus the ones bought (each laid on its own)
      lineCount: longlineId ? Math.min(LONGLINE_LINES.max, 1 + (profile.extraLines || 0)) : 0,
      haulerId,
      hauler: haulerId ? EQUIPMENT[haulerId].hauler : null,
      sonarId,
      lightsId,
      lights: lightsId ? EQUIPMENT[lightsId].lights : null,
      rodId,
      rod: rodId ? EQUIPMENT[rodId].rod : null,
    },
    sonar: sonarId ? createSonar(EQUIPMENT[sonarId].sonar) : null,
    viewScale: 1, // game seconds in one screen second at ×1 (the screen sets it; the sonar turns by the screen's clock)
    difficulty: profile.difficulty || 'normal', // (for 漁師の勘: how early the hunch comes)
    night,
    warnT: night ? hours.night.warn : hours.warn,
    endT: night ? hours.night.end : hours.end,
    levels: Object.fromEntries(Object.keys(METHODS).map((m) => [m, levelFromXp((profile.methods[m] || { xp: 0 }).xp)])),
    method: opts.method || planMethod(av.plan, { troll: trollId, longline: longlineId, lights: lightsId, rod: rodId }),
    plan: av.plan || null,
    plannedRoute: [],
    obs: createObservation(),
    op: null,
    opSeq: 0,
    line: null, // the longline being set or hauled now (or the last one worked)
    lines: [], // every longline put out this voyage (延縄, up to equip.lineCount in the water at once)
    lineSeq: 0,
    crew: opts.crew != null ? (opts.crew ? 1 : 0) : av.crew ? 1 : 0, // a hired deckhand on board
    bathy: { cells: {} }, // depths measured on this voyage by a mapping sounder (merged at landing)

    logs: [],
    hold: emptyHold(),
    capacityKg: model.holdKg,
    track: [{ x: start.x, y: start.y, t: world.time }],
    events: [],
    eventSeq: 1,
    messages: [],
    msgSeq: 1,
    radio: radio.map((r) => ({ ...r, delivered: false })),
    heard: [],
    autopilot: null,
    after: null, // what to do when the current operation ends: 'redrift' | 'return'
    phase: 'sea', // 'sea' | 'docked'
    flags: { warned: false, dayEnd: false },
    directHome: false, // the player chose 「すぐ港へ」 for the way home
    alarmOn: true, // 魚群アラーム (the screen sets it from the player's choice)
    alarmT: -1e9, // when the alarm last went
    bigCatches: [], // 大物: {species, size, w, record, t} (a fish 1.35 times its size's weight or more; `record` marks a new personal best among them)
    recordsAtStart: Object.fromEntries(Object.entries(profile.records || {}).map(([sp, r]) => [sp, r && r.max ? r.max.w : 0])),
    opSeconds: 0,
    nextTrackT: world.time + SIM.TRACK_EVERY_S,
  };
  say(v, v.plan ? `出港しました。今日の狙い：${v.plan.label}（根拠：${v.plan.basis}）` : '出港しました。魚探を見ながら漁場を探してください。');
  return v;
}

function planMethod(plan, gear) {
  const m = plan && plan.methodId;
  if (m === 'troll' && gear.troll) return 'troll';
  if (m === 'longline' && gear.longline) return 'longline';
  if (m === 'negyo' || m === 'oyogase') return m; // the reels are always on board (泳がせ needs アジ in the hold)
  if (m === 'ika' && gear.lights) return 'ika';
  if (m === 'jigging' && gear.rod) return 'jigging';
  return 'handline';
}

export function say(v, text, level = 'info') {
  v.messages.push({ id: v.msgSeq++, t: v.world.time, text, level });
  if (v.messages.length > 60) v.messages.shift();
}

function emit(v, ev) {
  v.events.push({ id: v.eventSeq++, t: v.world.time, ...ev });
  if (v.events.length > 100) v.events.shift();
}

export function boatModel(v) {
  return BOATS[v.modelId];
}

export function isOperating(v) {
  return !!(v.op && v.op.state !== 'ended');
}

export function isTrolling(v) {
  return isOperating(v) && v.op.methodId === 'troll';
}

export function isLonglining(v) {
  return isOperating(v) && v.op.methodId === 'longline';
}

/** Every longline of this voyage (older voyages kept only the one in `v.line`). */
function allLines(v) {
  if (!v.lines) v.lines = v.line ? [v.line] : [];
  return v.lines;
}

/** The longlines in the water now (being set, soaking or being hauled). */
export function linesInWater(v) {
  return allLines(v).filter(setInWater);
}

/** The longlines soaking now, nearest first (by the nearer end buoy). */
export function soakingLines(v) {
  return allLines(v)
    .filter((l) => l.state === 'soaking')
    .map((l) => ({ line: l, buoy: nearestBuoy(l, v.boat.x, v.boat.y) }))
    .sort((a, b) => a.buoy.dist - b.buoy.dist);
}

/** How many more lines can be put out now (the gear's lines not in the water). */
export function freeLines(v) {
  return Math.max(0, (v.equip.lineCount || (v.equip.longline ? 1 : 0)) - linesInWater(v).length);
}

/** The number of a line (1, 2, 3) as the screens call it. */
export function lineNo(v, line) {
  return allLines(v).indexOf(line) + 1;
}

/** Some longline is in the water (being set, soaking or being hauled). */
export function lineInWater(v) {
  return linesInWater(v).length > 0;
}

/** What the hold can still take, counting every fish already hooked anywhere. */
export function roomKg(v) {
  let busy = allLines(v).reduce((a, l) => a + hookedKg(l), 0);
  if (isOperating(v)) {
    if (METHODS[v.op.methodId].drift) busy += inFlightKg(v.op);
    else if (v.op.methodId === 'troll') busy += trollInFlightKg(v.op);
  }
  return v.capacityKg - v.hold.kg - busy;
}

/**
 * Advance by an arbitrary amount of game time using fixed steps. The leftover
 * (< one step, or anything beyond maxSteps) is returned as carry so no game

 * time is ever lost; the UI passes a per-frame maxSteps to stay responsive.
 * `stop` (optional) is asked every few steps and may end the call early (a time budget in the UI): the rest stays in the
 * carry. It decides only how many steps are done in this call, never what a step does, so the sea stays a function of game time.
 */
export function advanceVoyage(v, gameSeconds, carry = 0, maxSteps = Infinity, stop = null) {
  let acc = carry + gameSeconds;
  let steps = 0;
  while (acc >= SIM.STEP - 1e-9 && steps < maxSteps) {
    stepVoyage(v);
    acc -= SIM.STEP;
    steps++;
    if (stop && (steps & 3) === 0 && stop()) break;
  }
  return Math.max(0, acc);
}

/** Exactly one fixed simulation step. */
export function stepVoyage(v) {
  const dt = SIM.STEP;
  const w = v.world;
  const model = boatModel(v);
  w.time += dt;
  w.step += 1;

  if (v.phase === 'docked') {
    stepBoat(v.boat, model, w.cond, w.time, dt, 'docked');
    return;
  }

  // helm: movement assistance, or the trolling route / longline, or the player's hands
  if (isTrolling(v)) runTrollHelm(v, model);
  else if (isLonglining(v)) runLonglineHelm(v, model);
  else {
    v.boat.speedOverride = null;
    if (v.autopilot && !isOperating(v)) runAutopilot(v, model);
  }

  const mode = isOperating(v) && METHODS[v.op.methodId].drift ? (METHODS[v.op.methodId].lights ? 'anchor' : 'drift') : 'manual';
  stepBoat(v.boat, model, w.cond, w.time, dt, mode);
  // drifting onto a shore: say so (once in a while) so the line can be brought in and the boat set up-stream again
  if (mode !== 'manual' && (v.boat.grounded || v.boat.shoreNear)) {
    v.shoreT = (v.shoreT || 0) + dt;
    if (v.shoreT > 20 && w.time - (v.shoreSaidAt ?? -1e9) > 600) {
      v.shoreSaidAt = w.time;
      say(v, '岸に流されています。仕掛けを上げて、潮上へ回って流し直しましょう（R）', 'warn');
    }
  } else if (v.shoreT) v.shoreT = 0;

  // the sonar turns with the clock on the screen (display only; it reads the world, never changes it)
  if (v.sonar) stepSonar(v.sonar, w, v.boat, SIM.STEP / (v.viewScale || 1));

  // sounder pings on a fixed schedule, regardless of what the UI shows
  if (w.step % SIM.PING_EVERY_STEPS === 0) {
    const col = pingColumn(w, v.boat.x, v.boat.y, v.equip.sounder, v.obs.pingCount);
    // a two-frequency sounder: the low frequency's column, one a second: the screen's low picture; the automatic tana reads it when the narrow beam shows nothing
    // (the marks and the fisher's sense read `obs.cols` as before)
    if (v.equip.sounder.low && v.obs.pingCount % 2 === 0) {
      if (!v.obs.low) v.obs.low = [];
      v.obs.low.push({ ...pingColumn(w, v.boat.x, v.boat.y, v.equip.sounder.low, v.obs.pingCount), ping: v.obs.pingCount });
      if (v.obs.low.length > LOW_COLS) v.obs.low.shift();
    }
    pushColumn(v.obs, col);
    // every sounder knows the depth under the boat: the plotter keeps it along the track (kept after landing only by a mapping sounder)
    recordDepth(v.bathy.cells, v.boat.x, v.boat.y, col.bottomCenter);
    // a side-view sounder: the strip to port and starboard
    if (v.equip.sounder.side) {
      const side = sideColumn(w, v.boat.x, v.boat.y, v.boat.heading, v.equip.sounder, v.obs.pingCount);
      if (!v.obs.side) v.obs.side = [];
      // where each line was taken, so a tap on the picture can be put back on the chart
      v.obs.side.push({ t: side.t, vals: side.vals, x: Math.round(v.boat.x * 10) / 10, y: Math.round(v.boat.y * 10) / 10, h: Math.round(v.boat.heading * 1000) / 1000 });
      if (v.obs.side.length > 240) v.obs.side.shift();
      if (v.equip.sounder.mapping === 'swath') {
        // depths are measured out to about the water's depth on each side (a swath about twice the depth wide), never beyond the strip
        const reach = Math.max(10, col.bottomCenter);
        side.depths.forEach((d, k) => {
          if (k % 2 === 0 && Math.abs(side.offsets[k]) <= reach) recordDepth(v.bathy.cells, v.boat.x + Math.cos(v.boat.heading) * side.offsets[k], v.boat.y - Math.sin(v.boat.heading) * side.offsets[k], d);
        });
      }
    }
    if (isOperating(v)) {
      const st = v.op.stats;
      st.pings += 1;
      if (col.maxFish >= METHODS.handline.echoThreshold) {
        st.echoPings += 1;
        st.echoDepthSum += col.fishDepth || 0;
      }
      st.maxEcho = Math.max(st.maxEcho, col.maxFish);
    }
    maybeAutoMark(v, col);
    maybeAlarm(v);
  }

  // the longline's hooks fish on a fixed game-time cadence wherever the boat is
  const soakEvery = METHODS.longline.soakEvery;
  if (w.step % Math.round(soakEvery / SIM.STEP) === 0) {
    for (const line of allLines(v)) if (setInWater(line)) soakLongline(line, { world: w }, soakEvery);
  }

  if (v.op) {
    if (v.op.state !== 'ended') {
      const ctx = { world: w, boat: v.boat, obs: v.obs, hold: v.hold, capacityKg: v.capacityKg, reservedKg: allLines(v).reduce((a, l) => a + hookedKg(l), 0), onLand: (fish) => landFish(v, fish), keep: (fish, opts) => keepFish(v, fish, opts), takeBait: (sp) => takeLiveBait(v, sp), tanaPref: v.tanaPref ? v.tanaPref[v.op.methodId] : null };
      if (v.op.methodId === 'troll') stepTrollOperation(v.op, ctx, dt);
      else if (v.op.methodId === 'longline') stepLonglineOperation(v.op, v.line, ctx, dt);
      else stepOperation(v.op, ctx, dt);
      v.opSeconds += dt;
      // イカ釣り: the squid drawn in follow the lit boat; every 10 s more come in from the water around
      if (METHODS[v.op.methodId].lights && v.op.state !== 'ended') {
        for (const s of w.schools) if (s.light && s.opId === v.op.id) s.a = s.b = { x: v.boat.x, y: v.boat.y };
        if (v.op.state === 'running' && w.step % 100 === 0) gatherSquid(v);
      }
      // 根に潜られた (クエ): say it when it happens
      if ((v.op.stats.bolts || 0) > (v.op.boltsSaid || 0)) {
        v.op.boltsSaid = v.op.stats.bolts;
        say(v, '大物が掛かったが、根に潜られて糸を切られた（クエかもしれない）。仕掛けを付け直します。', 'warn');
      }
      // 落とし込み: the bait shows on the sounder but the sabiki gets nothing (told once per operation)
      if (v.op.stats && (v.op.stats.sabikiMiss || 0) > 0 && !v.op.sabikiMissSaid) {
        v.op.sabikiMissSaid = true;
        say(v, 'ベイトの反応はあるが、サビキに付かない（反応が薄いか、食い気がない）。');
      }
      // 根魚釣り: tell once per drift when the boat has drifted off the rocks (the sounder's bottom echo thins)
      if (v.op.methodId === 'negyo' && v.op.state === 'running' && w.step % 10 === 0) {
        const rock = bottomIsRocky(v.boat.x, v.boat.y);
        if (rock) v.op.wasOnRock = true;
        else if (v.op.wasOnRock && !v.op.offRockSaid) {
          v.op.offRockSaid = true;
          say(v, '底が岩から砂地に変わりました（魚探の底の反応が薄くなった）。根から外れたら R で流し直し。');
        }
      }
    }
    if (v.op.state === 'ended') finishOperation(v);
  }

  // 漁師の勘 (from the level the difficulty sets): the echo is there but nothing bites — or the bite has come on
  if (w.step % 300 === 0 && v.op && v.op.state === 'running') hunch(v);
  // bait at the surface, but the trolling lures get nothing: say what else can be tried (once per run)
  if (w.step % 600 === 0 && v.op && v.op.state === 'running' && v.op.methodId === 'troll') trollBaitHint(v);

  // the lookout: signs on the surface (鳥山・ナブラ・潮目) are called out when they come into sight
  if (w.step % 100 === 0) lookout(v);

  // radio calls from peers become known when they are made
  for (const r of v.radio) {
    if (r.delivered || w.time < r.deliverAt) continue;
    r.delivered = true;
    const heard = { ...r, acqDay: v.day, acqT: w.time };
    delete heard.delivered;
    delete heard.deliverAt;
    v.heard.push(heard);
    say(v, `無線（${peerName(r.speaker)}・${fmtClock(r.obsT)}の話）：${r.text}`, 'radio');
    emit(v, { type: 'radio', reportId: r.id });
  }

  if (w.time >= v.nextTrackT) {
    v.track.push({ x: v.boat.x, y: v.boat.y, t: w.time });
    if (v.track.length > 2000) v.track.shift();
    v.nextTrackT += SIM.TRACK_EVERY_S;
  }

  if (!v.flags.warned && w.time >= (v.warnT || TIME.WARN)) {
    v.flags.warned = true;
    say(v, `${fmtClock(v.warnT || TIME.WARN)}です。${fmtClock(v.endT || TIME.END)}には帰港を始めます。`, 'warn');
  }
  if (!v.flags.dayEnd && w.time >= (v.endT || TIME.END)) {
    v.flags.dayEnd = true;
    say(v, v.night ? '夜も更けたので帰港します。' : '日暮れが近いので帰港します。', 'warn');
    returnToPort(v, true);
  }
}

/** The school of squid gathered under this operation's light (one per species). */
function lightSchool(v, species) {
  const id = `LIGHT-${v.op.id}-${species}`;
  let s = v.world.schools.find((x) => x.id === id);
  if (!s) {
    s = normalizeSchool({ id, species, light: true, opId: v.op.id, habitat: 'light', area: areaNameAt(v.boat.x, v.boat.y), a: { x: v.boat.x, y: v.boat.y }, counts: { s: 0, m: 0, l: 0 }, sigmaH: 25, sigmaZ: 5, orbitR: 0, noiseSeed: 7 });
    v.world.schools.push(s);
  }
  return s;
}

/**
 * 集魚灯: once it is dark, squid from the water around are drawn in under the
 * boat — taken from their school one by one (expected numbers accumulate with
 * game time), so the light never makes squid out of nothing.
 */
function gatherSquid(v) {
  const w = v.world;
  const m = METHODS.ika;
  const dark = Math.max(0, Math.min(1, (w.time / 3600 - 17.3) / 1.2));
  const power = v.equip.lights ? v.equip.lights.power : 0;
  if (dark <= 0 || power <= 0) return;
  v.lightsLitS = (v.lightsLitS || 0) + 10; // (called every 10 game s while the squid op runs: the lamp's lit time, for its fuel)
  if (!v.op.gatherAcc) v.op.gatherAcc = {};
  for (let i = 0; i < w.schools.length; i++) {
    const s = w.schools[i];
    if (s.light || SPECIES[s.species].habit !== 'squid' || schoolTotal(s) <= 0) continue;
    const c = schoolCenter(s, w.time);
    const reach = s.sigmaH + ((v.equip.lights && v.equip.lights.reach) || m.gatherReach);
    const d = Math.hypot(c.x - v.boat.x, c.y - v.boat.y);
    const wgt = Math.exp(-(d * d) / (2 * reach * reach));
    if (wgt < 0.01) continue;
    let acc = (v.op.gatherAcc[s.id] || 0) + m.gatherRate * 10 * schoolTotal(s) * wgt * dark * power;
    while (acc >= 1 && schoolTotal(s) > 0) {
      const f = takeFish(w, i);
      if (!f) break;
      lightSchool(v, s.species).counts[f.size] += 1;
      v.op.stats.gathered = (v.op.stats.gathered || 0) + 1;
      acc -= 1;
    }
    v.op.gatherAcc[s.id] = acc;
  }
}

/** Call out surface signs that have just come into sight (once per sighting, again after 30 min). */
function lookout(v) {
  if (!v.seenCues) v.seenCues = {};
  const t = v.world.time;
  const vis = visibilityAt(v.world.cond, t); // in fog only what is close can be seen
  for (const c of visibleCues(surfaceCues(v.world, t), v.boat.x, v.boat.y).filter((x) => cueDistance(x, v.boat.x, v.boat.y) <= vis)) {
    const last = v.seenCues[c.id];
    v.seenCues[c.id] = t;
    if (last != null && t - last < 1800) continue;
    const d = cueDistance(c, v.boat.x, v.boat.y);
    const where = d < 60 ? 'すぐそば' : `${bearingOf(v.boat, c).name}・約${Math.round(d / 50) * 50}m`;
    const what = c.kind === 'birds' ? '鳥山が見えます' : c.kind === 'nabura' ? 'ナブラ（魚が水面で小魚を追っている）が見えます' : `潮目が出ています（${c.name}）`;
    say(v, `${what}（${where}）。`, 'sight');
    if (c.kind === 'birds' || c.kind === 'nabura') v.lastBaitSignT = t; // bait seen at the surface (for the trolling hint)
    emit(v, { type: 'sighting', kind: c.kind, x: c.x, y: c.y });
    addSight(v, c.kind, c.x, c.y, t, c.kind === 'shiome' ? { a: c.a, b: c.b } : null);
  }
}

/** What the player saw or heard with their own senses today (鳥山・ナブラ・潮目・いい反応): where and when. The chart draws them for 30 minutes. */
function addSight(v, kind, x, y, t, line = null) {
  if (!v.sights) v.sights = [];
  v.sights.push({ kind, x: Math.round(x), y: Math.round(y), t: Math.round(t), ...(line ? { a: { x: Math.round(line.a.x), y: Math.round(line.a.y) }, b: { x: Math.round(line.b.x), y: Math.round(line.b.y) } } : {}) });
  if (v.sights.length > 80) v.sights.splice(0, v.sights.length - 80);
}

const HUNCH_METHODS = ['handline', 'negyo', 'oyogase', 'ika', 'jigging', 'otoshikomi'];

/**
 * 漁師の勘（R09）: a seasoned fisher reads the bite from what the boat itself
 * sees — the sounder's echo under the boat and the bites on the hooks over the
 * last minutes — and, from a higher level, names the likely cause from the tide table
 * (public). Never from the school's hidden state. Said only when it changes.
 */
export function hunchNow(v) {
  const op = v.op;
  if (!op || !HUNCH_METHODS.includes(op.methodId)) return null;
  const level = v.levels[op.methodId] || 1;
  const [hunchFrom, causeFrom] = HUNCH[v.difficulty] || HUNCH.normal; // (a voyage saved before this has no difficulty: ふつう)
  if (level < hunchFrom) return null;
  const t = v.world.time;
  if (t - op.startT < 600) return null; // too early to tell
  const bites = op.biteTimes || [];
  const recent = bites.filter((b) => b > t - 600).length;
  const before = bites.filter((b) => b > t - 1800 && b <= t - 600).length;
  const cols = v.obs.cols.slice(-40); // the last 20 s under the boat (what a restored voyage also keeps)
  const echo = cols.length ? cols.filter((c) => c.maxFish >= 0.35).length / cols.length : 0;
  let state = null;
  if (echo >= 0.5 && recent <= 1 && before <= 3) state = 'dull';
  else if (recent >= 4 && recent >= before * 1.4 + 2) state = 'on';
  if (!state) return null;
  let cause = '';
  if (level >= causeFrom) {
    const p = tidePhase(v.world.cond, t, v.boat.x, v.boat.y);
    if (state === 'dull' && p.slack > 0.5) cause = '潮が止まっているせいか。動き出しを待つか、潮の緩い時間に強い根魚に切り替えるのも手だ';
    else if (state === 'dull' && p.running > 0.5 && p.speed > 0.28) cause = '潮が速すぎるのかもしれない';
    else if (state === 'on' && p.starting > 0.5) cause = '潮が動き出した';
    else if (state === 'dull') cause = '今日はこういう日なのかもしれない';
  }
  const text = state === 'dull' ? `（勘）反応はあるのに当たりが遠い。食い渋っている${cause ? `——${cause}` : ''}。` : `（勘）食いが立ってきた${cause ? `——${cause}` : ''}。`;
  return { state, text };
}

function hunch(v) {
  const h = hunchNow(v);
  if (!h) return;
  const last = v.hunch || { state: null, t: -1e9 };
  if (last.state === h.state && v.world.time - last.t < 1800) return;
  if (v.world.time - last.t < 600) return;
  v.hunch = { state: h.state, t: v.world.time };
  say(v, h.text);
}

/** Mid-water echoes the boat's own sounder has shown lately (bait or 青物 off the bottom). */
function midWaterEcho(v, n = 240) {
  return v.obs.cols.slice(-n).some((c) => c.maxFish >= 0.35 && c.fishDepth != null && c.fishDepth < c.bottom - 6);
}

/**
 * 表層にベイト、曳縄に食わない（要望2）: after 20 minutes of trolling with no
 * strike while bait has been seen (birds or a ナブラ, or bait on the sounder),
 * say what else can be tried — live bait or a jig fished down under the bait.
 * From what the boat has seen only; said once per trolling run.
 */
function trollBaitHint(v) {
  const op = v.op;
  const t = v.world.time;
  if (op.baitHintSaid || t - op.startT < 1200) return;
  if (op.stats.bites > (op.hintBites || 0)) {
    op.hintBites = op.stats.bites;
    op.hintFrom = t;
    return;
  }
  if (t - (op.hintFrom || op.startT) < 1200) return;
  const sawBait = (v.lastBaitSignT != null && t - v.lastBaitSignT < 2400) || midWaterEcho(v);
  if (!sawBait) return;
  op.baitHintSaid = true;
  const aji = baitInHold(v, 'aji');
  const ways = [];
  ways.push(aji > 0 ? `活きアジが${aji}尾あるので泳がせ釣り（T で切り替え、ベイトの下で止めて Space）` : 'アジを一本釣りで釣って生け簀に入れ、泳がせ釣り');
  if (v.equip.rod) ways.push('ジギング（ベイトの下までしゃくる）');
  say(v, `ベイトはいるのに曳縄に食わない。青物がベイトの下にいて、表層の疑似餌を追わないのかもしれない。${ways.join('か、')}も手だ。`, 'hint');
}

/**
 * The steps of 泳がせ (or ジギング) before starting, read from what the boat has
 * and has seen: live アジ in the hold, an echo worth fishing, the boat stopped.
 */
export function liveBaitSteps(v) {
  const m = METHODS[v.method];
  if (!m || (!m.liveBait && !m.jig && !m.sabiki)) return null;
  const steps = [];
  if (m.liveBait) {
    const n = baitInHold(v, m.liveBait);
    steps.push({ id: 'bait', ok: n > 0, text: n > 0 ? `活きアジ ${n}尾（魚倉）` : '活きアジがない → まず一本釣りでアジを釣る（T で一本釣りに）' });
  }
  const echo = midWaterEcho(v);
  const rock = v.obs.cols.slice(-60).some((c) => c.bt === 3 || c.bottomCenter - c.bottom > 1.5);
  const face = reefFace(v, rock);
  steps.push(face ? { id: 'face', ...face } : { id: 'face', ok: false, text: '瀬や大きな根へ（潮が当たる側＝潮表にエサが溜まり、青物が付く）。海図の瀬・自分の印・ソナーが手掛かり' });
  // the stream: 青物 feed while it runs; at slack they stop
  const tp = tidePhase(v.world.cond, v.world.time, v.boat.x, v.boat.y);
  steps.push({ id: 'tide', ok: tp.slack < 0.5, text: tp.slack < 0.5 ? `潮が動いている（${tp.running > 0.5 ? '効いている' : tp.rising ? '動き始め' : '緩み始め'}）` : '今は潮止まり：反応があっても食いにくい。潮が動き出すまで待つか、その間にアジを釣っておく' });
  steps.push({ id: 'echo', ok: echo, text: echo ? '魚探に中層の反応（ベイトの団子か、その下の青物）がある' : 'ベイトの団子や、その下・横の太い「へ」の字を探す（ソナー・鳥山も手掛かり）' });
  const stopped = Math.abs(v.boat.speed) <= m.maxStartSpeed;
  steps.push({ id: 'stop', ok: stopped, text: stopped ? '船は止まっている' : '減速して止める（S・▼）' });
  // 落とし込み: a word on how the bait takes (a hint, never a blocker)
  if (m.sabiki) steps.push({ id: 'note', ok: false, text: '反応が濃く、底から立ち上がる柱はよく付く。薄い反応・散った反応・食い気のない時間は、映っていても付かないことがある。' });
  // the steps that only help (the place, the stream, the echo, the note) never block the start
  return { method: v.method, steps, ready: steps.every((x) => x.ok || x.id === 'echo' || x.id === 'face' || x.id === 'tide' || x.id === 'note') };
}

/**
 * 潮表: is the boat on the side of a reef the stream meets? From the chart's
 * named reefs, or a big rock the sounder is showing now, and the stream the
 * boat is in (never from the fish). Null when no reef is near.
 */
export function reefFace(v, rockNow = false) {
  const t = v.world.time;
  const c = currentAt(v.world.cond, t, v.boat.x, v.boat.y);
  const sp = Math.hypot(c.x, c.y);
  let best = null;
  for (const h of Object.values(HOLDS)) {
    const dist = Math.hypot(v.boat.x - h.x, v.boat.y - h.y);
    if (dist > h.face * 1.8 + 60) continue;
    if (!h.area && !rockNow) continue; // a pinnacle off the chart counts once the sounder shows it
    if (!best || dist < best.dist) best = { h, dist };
  }
  if (!best) return null;
  const name = best.h.area || '大きな根';
  // the same phase as the 潮 chip at the top of the screen
  if (tidePhase(v.world.cond, t, v.boat.x, v.boat.y).slack > 0.5 || sp < 0.01) return { ok: false, text: `${name}にいる。今は潮止まり（潮が動き出すと、潮が当たる側にエサと魚が寄る）` };
  const up = -((v.boat.x - best.h.x) * c.x + (v.boat.y - best.h.y) * c.y) / sp;
  const side = compass8(-c.x, -c.y);
  if (up > best.h.face * 0.3) return { ok: true, text: `${name}の潮表（潮が当たる${side}側）にいる` };
  return { ok: false, text: `${name}の潮裏か真上にいる → 潮が当たる${side}側へ回る（潮は${compass8(c.x, c.y)}へ流れている）` };
}

/** How many fish of a species are in the hold (live bait for 泳がせ). */
export function baitInHold(v, species) {
  const c = v.hold.counts[species];
  return c ? c.s + c.m + c.l : 0;
}

/** Take one fish from the hold as live bait (smallest first). Recorded so settlement stays consistent. */
function takeLiveBait(v, species) {
  const c = v.hold.counts[species];
  if (!c) return false;
  const size = SPECIES[species].sizeOrder.find((k) => c[k] > 0);
  if (!size) return false;
  c[size] -= 1;
  v.hold.count -= 1;
  v.hold.kg = Math.max(0, v.hold.kg - SPECIES[species].sizes[size].kg);
  if (!v.baitUsed) v.baitUsed = {};
  if (!v.baitUsed[species]) v.baitUsed[species] = { s: 0, m: 0, l: 0 };
  v.baitUsed[species][size] += 1;
  return true;
}

/**
 * 取り込み: bring the fish aboard one by one. A fish goes into the hold only if it fits (`hold.kg + kg <= capacity`, the same sum
 * landFish makes); one that does not is skipped and the smaller ones after it may still go in. What does not fit is released
 * back to its school (the total of school + hold + hooks stays the same), with a line in the log.
 * `opts.quiet` leaves the line out (a longline haul tells its releases once, in the closing message).
 * Returns { kept, released }.
 */
function keepFish(v, fish, opts) {
  const kept = [];
  const released = [];
  let kg = v.hold.kg;
  for (const f of fish) {
    if (kg + f.kg <= v.capacityKg) {
      kept.push(f);
      kg += f.kg;
    } else released.push(f);
  }
  if (kept.length) landFish(v, kept);
  for (const f of released) returnFish(v.world, f);
  if (released.length && !(opts && opts.quiet)) {
    const by = {};
    for (const f of released) by[f.species] = (by[f.species] || 0) + 1;
    const what = Object.entries(by).map(([sp, n]) => `${SPECIES[sp].name}${n}${SPECIES[sp].unit}`).join('・');
    const rkg = released.reduce((a, f) => a + f.kg, 0);
    const left = Math.max(0, v.capacityKg - v.hold.kg);
    say(v, `魚倉に入らないので、${what}（約${rkg >= 10 ? Math.round(rkg) : Math.round(rkg * 10) / 10}kg）をリリースした（残り${left.toFixed(1)}kg）`);
  }
  return { kept, released };
}

function landFish(v, fish) {
  if (!v.best) v.best = {};
  if (!v.bigCatches) v.bigCatches = []; // (a voyage saved before 大物 was counted)
  for (const f of fish) {
    v.hold.counts[f.species][f.size] += 1;
    v.hold.kg += f.kg;
    v.hold.count += 1;
    // the biggest of each fish this voyage (大物記録), with where and when
    const w = f.w || f.kg;
    if (!v.best[f.species] || w > v.best[f.species].w) v.best[f.species] = { w, size: f.size, x: Math.round(v.boat.x), y: Math.round(v.boat.y), t: Math.round(v.world.time), area: areaNameAt(v.boat.x, v.boat.y) };
    // 大物: 1.35 times the weight of its size (a personal record alone does not make one; it only marks `record`)
    const nominal = SPECIES[f.species].sizes[f.size].kg;
    const before = Math.max((v.recordsAtStart && v.recordsAtStart[f.species]) || 0, ...v.bigCatches.filter((b) => b.species === f.species).map((b) => b.w), 0);
    const heavy = w >= nominal * 1.35;
    const record = before > 0 && w > before;
    if (heavy) {
      v.bigCatches.push({ species: f.species, size: f.size, w, record, t: Math.round(v.world.time) });
      // the plain word 「大物！」 only for 1.6 times its size's weight and 1 kg or more; a record alone is just a mark
      say(v, w >= nominal * 1.6 && w >= 1 ? `大物！ ${SPECIES[f.species].name} ${w.toFixed(2)}kg${record ? '（自己記録）' : ''}` : `良型 ${SPECIES[f.species].name} ${w.toFixed(2)}kg`);
      emit(v, { type: 'bigCatch', species: f.species, size: f.size, w, record });
    }
  }
  emit(v, { type: 'landed', fish: fish.map((f) => ({ species: f.species, size: f.size, kg: f.kg })) });
}

/**
 * いい反応（魚群アラーム）: a real sounder can sound when a strong echo stands off the bottom. Here: the last three columns all show an
 * echo of 0.6 or more at least 2 m above the bottom (the picture only — never the fish themselves); not again within 60 s.
 */
export function goodEchoNow(v) {
  const cols = v.obs.cols.slice(-3);
  if (cols.length < 3) return null;
  for (const c of cols) if (!(c.maxFish >= 0.6) || c.fishZ == null || c.bottomCenter - c.fishZ < 2) return null;
  const z = cols.reduce((a, c) => a + c.fishZ, 0) / 3;
  return { depth: z, bottom: cols[2].bottomCenter };
}

function maybeAlarm(v) {
  if (!v.alarmOn || v.world.time - v.alarmT < 60) return;
  const g = goodEchoNow(v);
  if (!g) return;
  v.alarmT = v.world.time;
  say(v, `いい反応！ ${Math.round(g.depth)}m（水深${Math.round(g.bottom)}m）`);
  emit(v, { type: 'goodEcho', depth: Math.round(g.depth), bottom: Math.round(g.bottom) });
  addSight(v, 'echo', v.boat.x, v.boat.y, v.world.time);
}

function maybeAutoMark(v, col) {
  const o = v.obs;
  if (col.maxFish < 0.5) return;
  const last = o.marks.filter((m) => m.kind === 'auto').slice(-1)[0];
  if (last && v.world.time - last.t < 90 && Math.hypot(last.x - col.x, last.y - col.y) < 120) return;
  pushVoyageMark(o, { id: o.markSeq++, kind: 'auto', x: col.x, y: col.y, t: col.t, depth: col.fishDepth, bottom: col.bottom });
}

/** Next sonar range (the old picture was drawn at another scale, so it is cleared). */
export function cycleSonarRange(v) {
  const sn = v.sonar;
  if (!sn) return null;
  sonarCommand(sn, 'rangeNext');
  return sn.range;
}

/** A sonar control (see sonarCommand). Returns the sonar, or null when none is fitted. */
export function sonarCmd(v, cmd) {
  if (!v.sonar) return null;
  sonarCommand(v.sonar, cmd);
  return v.sonar;
}

/**
 * A mark at a chosen point: a sonar echo, a side-view echo or a past sounder
 * column (the boat has moved on since). The depths are what the instruments
 * showed — the bottom there, and the echo depth when the player picked one.
 */
export function addMarkAt(v, x, y, kind = 'manual', { echo = null, bottom = null, name = '', memo = '', cat = 'other', keep = 'today' } = {}) {
  const o = v.obs;
  const m = newVoyageMark(o, MARK_KINDS[kind] ? kind : 'manual', x, y, v.world.time, { echo, bottom, name, memo, cat, keep });
  pushVoyageMark(o, m);
  say(v, `${(MARK_KINDS[m.kind] || MARK_KINDS.manual).label}の位置に印を付けました。`);
  return m;
}

/** The spot of M (a mark where the boat is now) and what the sounder shows under it — the mark itself is made when the player saves it. */
export function boatSpot(v) {
  const col = v.obs.cols[v.obs.cols.length - 1];
  return { x: v.boat.x, y: v.boat.y, echo: col ? col.fishDepth : null, bottom: col ? col.bottom : null };
}

/** M: a mark where the boat is now, with what the sounder shows under it. */
export function addManualMark(v, opts = {}) {
  const o = v.obs;
  const col = o.cols[o.cols.length - 1];
  const m = newVoyageMark(o, 'manual', v.boat.x, v.boat.y, v.world.time, { echo: col ? col.fishDepth : null, bottom: col ? col.bottom : null, ...opts });
  pushVoyageMark(o, m);
  say(v, '現在地に印を付けました。');
  return m;
}

/** Name / memo for one of today's marks. */
export function editVoyageMark(v, id, { name, memo, cat }) {
  const m = v.obs.marks.find((x) => x.id === id && x.kind !== 'auto');
  if (!m) return { ok: false, reason: 'その印は見つかりません。' };
  if (name !== undefined) m.name = cleanText(name, MARK_LIMITS.name);
  if (memo !== undefined) m.memo = cleanText(memo, MARK_LIMITS.memo);
  if (cat !== undefined) m.cat = MARK_CATS[cat] ? cat : 'other';
  return { ok: true };
}

/** Delete one of today's marks. */
export function removeVoyageMark(v, id) {
  const i = v.obs.marks.findIndex((x) => x.id === id && x.kind !== 'auto');
  if (i < 0) return { ok: false, reason: 'その印は見つかりません。' };
  v.obs.marks.splice(i, 1);
  return { ok: true };
}

/**
 * Run straight to a point (a mark): the planned route is replaced by this one
 * point and the boat runs there and stops (movement assistance; steering
 * cancels it). It never looks for fish.
 */
export function routeTo(v, p) {
  if (isTrolling(v)) return { ok: false, reason: '曳縄中は使えません（曳く航路は海図で決めてください）。' };
  if (isLonglining(v)) return { ok: false, reason: v.op.kind === 'set' ? '投縄中です。' : '揚げ縄中です。' };
  const keepRoute = v.plannedRoute;
  const keepAp = v.autopilot;
  v.plannedRoute = [];
  if (v.autopilot && v.autopilot.kind === 'route') v.autopilot = null;
  const r = addRoutePoint(v, p);
  if (!r.ok) {
    v.plannedRoute = keepRoute;
    v.autopilot = keepAp;
    return r;
  }
  const run = runRoute(v);
  if (!run.ok) {
    v.plannedRoute = keepRoute;
    v.autopilot = keepAp;
  }
  return run;
}

function runAutopilot(v, model) {
  const ap = v.autopilot;
  const target = ap.route[ap.leg];
  const isLast = ap.leg === ap.route.length - 1;
  const cmd = autopilotCommand(v.boat, model, target, isLast ? 140 : 60, isLast ? 15 : 40);
  if (cmd.arrived) {
    if (!isLast) {
      ap.leg += 1;
      return;
    }
    v.boat.throttle = model.steps.stop;
    v.boat.rudder = 0;
    if (Math.abs(v.boat.speed) > 0.4) return; // wait until the boat has stopped
    v.autopilot = null;
    if (ap.kind === 'return') {
      v.phase = 'docked';
      v.boat.x = PORT.dock.x;
      v.boat.y = PORT.dock.y + 20;
      v.boat.speed = 0;
      say(v, '帰港しました。水揚げします。');
    } else if (ap.kind === 'redrift') {
      const r = startOperation(v);
      if (!r.ok) say(v, r.reason, 'warn');
    } else if (ap.kind === 'haul') {
      const r = startHaul(v);
      if (!r.ok) say(v, r.reason, 'warn');
    } else if (ap.kind === 'route') {
      v.plannedRoute = [];
      say(v, '航路の終点に着きました（停止）。');
    }
    return;
  }
  v.boat.rudder = cmd.rudder;
  v.boat.throttle = cmd.throttle;
}

/** Lay the line along the chosen route, or follow it while hauling. */
function runLonglineHelm(v, model) {
  const op = v.op;
  if (op.kind === 'set') {
    const r = op.route;
    if (r.idx < r.points.length) {
      const cmd = autopilotCommand(v.boat, model, r.points[r.idx], 0, 25);
      if (cmd.arrived) r.idx += 1;
    }
  }
  const target = longlineHelmTarget(op, v.line, v.boat);
  const cmd = autopilotCommand(v.boat, model, target, 0, 3);
  v.boat.rudder = cmd.arrived ? 0 : cmd.rudder;
  v.boat.speedOverride = longlineTargetSpeed(op);
  v.boat.throttle = model.steps.deadSlow;
}

/** Follow the chosen trolling route back and forth at towing speed. */
function runTrollHelm(v, model) {
  const op = v.op;
  const r = op.route;
  const target = r.points[r.idx];
  const cmd = autopilotCommand(v.boat, model, target, 0, 40);
  if (cmd.arrived) {
    let next = r.idx + r.dir;
    if (next < 0 || next >= r.points.length) {
      r.dir = -r.dir;
      next = r.idx + r.dir;
    }
    r.idx = Math.max(0, Math.min(r.points.length - 1, next));
  }
  v.boat.rudder = cmd.arrived ? 0 : cmd.rudder;
  v.boat.speedOverride = trollTargetSpeed(op);
  v.boat.throttle = model.steps.slow; // shown on the HUD; the speed itself is speedOverride
}

// ---------------------------------------------------------------------------
// Player commands (decisions). Each returns {ok, reason?}.

export function setHelm(v, { throttle, rudder }) {
  if (v.phase !== 'sea') return { ok: false, reason: '停泊中です。' };
  if (isTrolling(v)) return { ok: false, reason: '曳縄中は決めた航路を自動で走ります。航路は海図（C）で変更、止めるときは Space。' };
  if (isLonglining(v)) return { ok: false, reason: v.op.kind === 'set' ? '投縄中は決めた航路に沿って自動で縄を張ります。' : '揚げ縄中は縄に沿って自動で進みます。' };
  if (isOperating(v)) return { ok: false, reason: '操業中は船を流しています。動かすには「回収・終了」してください。' };
  if (v.autopilot) {
    if (v.flags.dayEnd && (v.autopilot.kind === 'return' || v.autopilot.kind === 'haul')) return { ok: false, reason: v.autopilot.kind === 'haul' ? '日暮れが近いので、縄を揚げて帰港します。' : '帰港中です。' };
    const kind = v.autopilot.kind;
    v.autopilot = null;
    say(v, { return: '自動帰港を取り消しました。', haul: 'ブイへの移動を取り消しました（縄は浸けたまま）。', route: '航路の移動を取り消しました（航路は残しています）。' }[kind] || '流し直しの移動を取り消しました。');
  }
  const model = boatModel(v);
  if (throttle != null) v.boat.throttle = Math.max(0, Math.min(model.speeds.length - 1, throttle));
  if (rudder != null) v.boat.rudder = Math.max(-1, Math.min(1, rudder));
  return { ok: true };
}

/** Choose the method for the next operation (only gear that is on board). */
export function setMethod(v, methodId) {
  if (!METHODS[methodId]) return { ok: false, reason: '不明な漁法です。' };
  if (isOperating(v)) return { ok: false, reason: '操業中は漁法を変えられません。回収してからにしてください。' };
  if (methodId === 'troll' && !v.equip.troll) return { ok: false, reason: '曳縄具を積んでいません（港の「装備・船」で取り付け）。' };
  if (methodId === 'longline' && !v.equip.longline) return { ok: false, reason: '延縄具を積んでいません（港の「装備」で取り付け）。' };
  if (methodId === 'ika' && !v.equip.lights) return { ok: false, reason: '集魚灯を積んでいません（港の「装備」で屋根に取り付け）。' };
  if (methodId === 'jigging' && !v.equip.rod) return { ok: false, reason: 'ジギングロッドを積んでいません（港の「装備」で竿立てに取り付け）。' };
  v.method = methodId;
  return { ok: true };
}

export function canStartOperation(v) {
  if (v.phase !== 'sea') return { ok: false, reason: '海上でのみ操業できます。' };
  if (isOperating(v)) return { ok: false, reason: 'すでに操業中です。' };
  if (v.autopilot && v.autopilot.kind === 'return') return { ok: false, reason: '帰港中です。' };
  if (Math.hypot(v.boat.x - PORT.dock.x, v.boat.y - PORT.dock.y) < 300) return { ok: false, reason: '港の中では操業できません。' };
  const depth = depthAt(v.boat.x, v.boat.y);
  if (v.method === 'longline') {
    if (!v.equip.longline) return { ok: false, reason: '延縄具を積んでいません。' };
    // near a soaking line's buoy: haul it; otherwise put out a free line; with none free, go and haul the nearest
    const soak = soakingLines(v);
    if (soak.length && soak[0].buoy.dist <= METHODS.longline.nearBuoy * 2) return { ok: true, haul: true };
    if (freeLines(v) > 0) {
      const route = lineRouteFrom(v);
      if (!route.ok) return route;
      return { ok: true };
    }
    if (soak.length) return { ok: true, haul: true };
    return { ok: false, reason: 'すべての縄が使用中です。' };
  }
  if (v.method === 'troll') {
    if (!v.equip.troll) return { ok: false, reason: '曳縄具を積んでいません。' };
    if (depth < 6) return { ok: false, reason: '浅すぎて曳縄を流せません。' };
    const route = trollRouteFrom(v);
    if (!route.ok) return route;
    return { ok: true };
  }
  const m = METHODS[v.method] && METHODS[v.method].drift ? METHODS[v.method] : METHODS.handline;
  if (Math.abs(v.boat.speed) > m.maxStartSpeed) return { ok: false, reason: '船を止めてから操業を始めます（停止まで減速）。' };
  if (!v.obs.cols.length) return { ok: false, reason: '魚探の反応を待っています。' };
  if (depth < 6) return { ok: false, reason: `浅すぎて${m.name}の仕掛けを流せません。` };
  if (m.lights && !v.equip.lights) return { ok: false, reason: '集魚灯を積んでいません。' };
  if (m.jig && !v.equip.rod) return { ok: false, reason: 'ジギングロッドを積んでいません。' };
  if (m.liveBait && baitInHold(v, m.liveBait) < 1) return { ok: false, reason: '活きエサのアジがありません。先に一本釣りでアジを釣ってください（魚倉のアジを1尾ずつ使います）。' };
  return { ok: true };
}

/** The route trolling would use now: the planned points, or straight ahead and back. */
export function trollRouteFrom(v) {
  const here = { x: v.boat.x, y: v.boat.y };
  if (v.plannedRoute.length) {
    const pts = [here, ...v.plannedRoute];
    const chk = validateRoute(pts);
    return chk.ok ? { ok: true, points: pts, planned: true } : chk;
  }
  const pts = defaultRoute(v.boat);
  return pts ? { ok: true, points: pts, planned: false } : { ok: false, reason: 'この向きでは航路が取れません。向きを変えるか、海図で航路を決めてください。' };
}

/** The route the longline would be laid along now: the planned points, or straight ahead. */
export function lineRouteFrom(v) {
  const gear = v.equip.longline;
  const here = { x: v.boat.x, y: v.boat.y };
  if (v.plannedRoute.length) {
    const pts = [here, ...v.plannedRoute];
    const chk = validateLineRoute(pts, gear);
    return chk.ok ? { ok: true, points: pts, planned: true } : chk;
  }
  const len = (gear.hooks - 1) * gear.spacing + 40;
  const end = { x: v.boat.x + Math.sin(v.boat.heading) * len, y: v.boat.y + Math.cos(v.boat.heading) * len };
  const chk = validateLineRoute([here, end], gear);
  if (!chk.ok) return { ok: false, reason: `今の向きでは縄を張れません：${chk.reason}` };
  return { ok: true, points: [here, end], planned: false };
}

export function startOperation(v) {
  const c = canStartOperation(v);
  if (!c.ok) return c;
  if (c.haul) return haulLongline(v);
  v.autopilot = null;
  v.directHome = false;
  v.opSeq += 1;
  const depth = depthAt(v.boat.x, v.boat.y);
  if (v.method === 'longline') {
    const route = lineRouteFrom(v);
    v.lineSeq += 1;
    v.line = createLonglineSet({ id: `${v.id}-ll${v.lineSeq}`, gearId: v.equip.longlineId, gear: v.equip.longline, startT: v.world.time, start: { x: v.boat.x, y: v.boat.y } });
    allLines(v).push(v.line);
    v.line.startConditions = conditionsSnapshot(v);
    v.line.plan = v.plan ? { key: v.plan.key, label: v.plan.label, basis: v.plan.basis } : null;
    v.op = createSetOperation({ id: `${v.id}-op${v.opSeq}`, voyageId: v.id, level: v.levels.longline, set: v.line, route: route.points, startT: v.world.time, x: v.boat.x, y: v.boat.y });
    v.plannedRoute = [];
    say(v, `${v.equip.lineCount > 1 ? `${lineNo(v, v.line)}番の縄の` : ''}投縄開始（${areaNameAt(v.boat.x, v.boat.y)}・水深${depth.toFixed(0)}m${route.planned ? '' : '・今の向きにまっすぐ'}）。針${v.equip.longline.hooks}本を張ります。`);
    return { ok: true };
  }
  if (v.method === 'troll') {
    const route = trollRouteFrom(v);
    v.op = createTrollOperation({
      id: `${v.id}-op${v.opSeq}`,
      voyageId: v.id,
      level: v.levels.troll,
      gear: v.equip.troll,
      gearId: v.equip.trollId,
      startT: v.world.time,
      x: v.boat.x,
      y: v.boat.y,
      route: route.points,
      hands: 1 + v.crew,
    });
    v.op.startConditions = conditionsSnapshot(v);
    say(v, `曳縄開始（${areaNameAt(v.boat.x, v.boat.y)}・航路${Math.round(routeLength(route.points))}m${route.planned ? '' : '：今の向きで往復'}）。航行と仕掛けの作業は自動です。`);
    return { ok: true };
  }
  v.boat.throttle = boatModel(v).steps.stop;
  v.boat.rudder = 0;
  const hookMethod = METHODS[v.method] && METHODS[v.method].drift ? v.method : 'handline';
  v.op = createOperation({
    id: `${v.id}-op${v.opSeq}`,
    voyageId: v.id,
    methodId: hookMethod,
    level: v.levels[hookMethod],
    // ジギング works the one rod from the rack; the other methods every fitted reel
    // (the automatic machines only where they can work alone: 一本釣り・イカ釣り)
    rigs: hookMethod === 'jigging' ? [{ slotId: 'rod_rack', label: 'ジギング', reelId: v.equip.rodId, reel: v.equip.rod.reel }] : v.equip.rigs.filter((r) => !r.machine || (METHODS[hookMethod].machineOk && r.machine.methods.includes(hookMethod))),
    startT: v.world.time,
    x: v.boat.x,
    y: v.boat.y,
    hands: 1 + v.crew,
  });
  v.op.startConditions = conditionsSnapshot(v);
  // a rough sea (やや時化): the boat pitches, baiting and unhooking take longer
  if (v.world.cond.weather && v.world.cond.weather.rough) {
    v.op.skill = { ...v.op.skill, rebait: v.op.skill.rebait * 1.25, unhook: v.op.skill.unhook * 1.25 };
    say(v, '海が荒れていて、手元の作業に時間がかかります。', 'warn');
  }
  if (depth > v.equip.reel.maxDepth) say(v, `水深${depth.toFixed(0)}mはリールの対応水深${v.equip.reel.maxDepth}mを超えています。届く深さまでで操業します。`, 'warn');
  if (hookMethod === 'ika') say(v, `パラアンカーを入れ、集魚灯を点けてイカ釣り開始（${areaNameAt(v.boat.x, v.boat.y)}・水深${depth.toFixed(0)}m）。${v.world.time < dayTimes(v.day).sunset ? 'まだ明るいので灯の効きは弱い。暗くなるにつれて寄ってくる。' : '暗くなるにつれて、まわりのイカが船の下に寄ってくる。'}`);
  else if (hookMethod === 'oyogase') say(v, `泳がせ釣り開始（${areaNameAt(v.boat.x, v.boat.y)}・水深${depth.toFixed(0)}m）。魚倉の活きアジ（残り${baitInHold(v, 'aji')}尾）を1尾ずつ使います。`);
  else if (hookMethod === 'otoshikomi') say(v, `落とし込み開始（${areaNameAt(v.boat.x, v.boat.y)}・水深${depth.toFixed(0)}m・竿${v.op.lines.length}本）。サビキをベイトの層に落とし、掛かったらそのまま底まで落とします。`);
  else if (hookMethod === 'jigging') say(v, `ジギング開始（${areaNameAt(v.boat.x, v.boat.y)}・水深${depth.toFixed(0)}m）。底まで落として、しゃくり上げてはまた落とします。根の上では根掛かりでジグを失うことがあります。`);
  else if (hookMethod === 'negyo') say(v, `根魚釣り開始（${areaNameAt(v.boat.x, v.boat.y)}・水深${depth.toFixed(0)}m）。底を切って流します。根の真上を通るように流し直し（R）を使ってください。`);
  else say(v, `操業開始（${areaNameAt(v.boat.x, v.boat.y)}・水深${depth.toFixed(0)}m）。投入から回収まで自動で行います。`);
  return { ok: true };
}

/**
 * 揚げ縄: haul the soaking line. If another operation runs it is finished
 * first; if the boat is away from the line it runs to the nearer end buoy
 * (movement assistance) and starts hauling there.
 */
export function haulLongline(v, after = null, which = null) {
  const soak = soakingLines(v);
  if (!soak.length) {
    if (v.line && (v.line.state === 'setting' || v.line.state === 'hauling')) return { ok: false, reason: v.line.state === 'setting' ? '投縄中です。張り終えてから揚げます。' : 'すでに揚げ縄中です。' };
    return { ok: false, reason: '海に入っている縄がありません。' };
  }
  if (isLonglining(v)) return { ok: false, reason: v.op.kind === 'set' ? '投縄中です。張り終えてから揚げます。' : 'すでに揚げ縄中です。' };
  // which line: the one asked for (by number), else the nearest soaking one
  const pick = (which != null && soak.find((x) => lineNo(v, x.line) === which)) || soak[0];
  if (!isOperating(v)) v.line = pick.line;
  else v.haulNext = lineNo(v, pick.line);
  if (after) v.afterHaul = after;
  if (isOperating(v)) {
    if (v.op.state === 'running') requestStop(v.op, 'haul');
    v.after = 'haul';
    say(v, '今の仕掛けを回収してから、縄を揚げに向かいます。');
    return { ok: true };
  }
  const b = nearestBuoy(v.line, v.boat.x, v.boat.y);
  if (b.dist <= METHODS.longline.nearBuoy) return startHaul(v);
  v.autopilot = { kind: 'haul', route: [{ x: b.x, y: b.y }], leg: 0 };
  say(v, `${v.equip.lineCount > 1 ? `${lineNo(v, v.line)}番の` : ''}縄の${b.end === 'start' ? '入れ始め' : '入れ終わり'}のブイへ向かい、着いたら揚げます（移動補助。操船すると取り消し）。`);
  return { ok: true };
}

function startHaul(v) {
  if (!v.line || v.line.state !== 'soaking') return { ok: false, reason: '揚げる縄がありません。' };
  const b = nearestBuoy(v.line, v.boat.x, v.boat.y);
  if (b.dist > METHODS.longline.nearBuoy * 1.5) return { ok: false, reason: 'ブイから離れています。' };
  v.autopilot = null;
  v.opSeq += 1;
  v.op = createHaulOperation({ id: `${v.id}-op${v.opSeq}`, voyageId: v.id, level: v.levels.longline, set: v.line, fromEnd: b.end, startT: v.world.time, x: v.boat.x, y: v.boat.y, hands: 1 + v.crew, machineHaul: v.equip.hauler ? v.equip.hauler.haul : 0 });
  if (v.afterHaul) {
    v.after = v.afterHaul;
    v.afterHaul = null;
  }
  const soakMin = Math.round((v.world.time - v.line.setEndT) / 60);
  say(v, `${v.equip.lineCount > 1 ? `${lineNo(v, v.line)}番の縄の` : ''}揚げ縄開始（浸け${soakMin}分）。縄に沿って進みながら自動で揚げます。`);
  return { ok: true };
}

export function stopOperation(v, reason = 'player') {
  if (isLonglining(v)) return { ok: false, reason: v.op.kind === 'set' ? '投縄は最後まで張ります（数分）。' : '揚げ縄は最後まで揚げます。' };
  if (!isOperating(v)) return { ok: false, reason: '操業していません。' };
  if (v.op.state === 'stopping') return { ok: false, reason: '回収中です。' };
  requestStop(v.op, reason);
  say(v, '仕掛けを回収しています…');
  return { ok: true };
}

/** Route points the boat can run to from where it is (the boat's own spot is not checked for depth). */
function checkRoutePoints(points, from) {
  if (!points.length) return { ok: false, reason: '航路の点がありません。' };
  // validateRoute wants two or more points: a single point is checked as a zero-length route
  return validateRoute(points.length === 1 ? [points[0], points[0]] : points, { x: from.x, y: from.y });
}

/** Add a waypoint to the route (trolling / where the longline goes / plain movement; applied at once while trolling). */
/** Is this point inside the boat's navigation zone (航行区域)? */
export function inRange(v, p) {
  const r = boatModel(v).range;
  return !r || r.maxY == null || p.y <= r.maxY;
}

export function addRoutePoint(v, p) {
  if (v.plannedRoute.length >= MAX_ROUTE_POINTS) return { ok: false, reason: `航路の点は${MAX_ROUTE_POINTS}つまでです。` };
  if (!inRange(v, p)) return { ok: false, reason: `${boatModel(v).name}の航行区域（${boatModel(v).range.label}）の外です。それより沖へは中型漁船で行けます。` };
  const pt = { x: Math.round(p.x), y: Math.round(p.y) };
  let next = [...v.plannedRoute, pt];
  // from inside the harbour, a route goes out through the harbour mouth first
  const mouth = { x: PORT.entrance.x, y: PORT.entrance.y + 40 };
  if (!v.plannedRoute.length && !isTrolling(v) && Math.hypot(v.boat.x - PORT.entrance.x, v.boat.y - PORT.entrance.y) < 420 && !clearPath({ x: v.boat.x, y: v.boat.y }, pt) && clearPath(mouth, pt)) {
    next = [mouth, pt];
  }
  const chk = checkRoutePoints(next, v.boat);
  if (!chk.ok) return chk;
  v.plannedRoute = next;
  if (isTrolling(v)) applyRouteNow(v);
  if (v.autopilot && v.autopilot.kind === 'route') v.autopilot.route.push({ ...next[next.length - 1] });
  return { ok: true };
}

export function clearRoute(v) {
  v.plannedRoute = [];
  if (v.autopilot && v.autopilot.kind === 'route') {
    v.autopilot = null;
    v.boat.throttle = boatModel(v).steps.stop;
    v.boat.rudder = 0;
    say(v, '航路を消し、移動をやめました。');
  }
  if (isTrolling(v)) {
    const pts = defaultRoute(v.boat);
    if (pts) {
      v.op.route = { points: pts, idx: 1, dir: 1, changes: v.op.route.changes + 1 };
      say(v, '航路を消しました。今の向きで往復します。');
    }
  }
  return { ok: true };
}

function applyRouteNow(v) {
  v.op.route = { points: [{ x: v.boat.x, y: v.boat.y }, ...v.plannedRoute], idx: 1, dir: 1, changes: v.op.route.changes + 1 };
  say(v, `航路を変更しました（経由点${v.plannedRoute.length}）。`);
}

/**
 * Run the planned chart route (movement assistance, any method): the boat
 * steers through the points and stops at the last one. Steering cancels it.
 * An operation in progress is retrieved first. It never looks for fish.
 */
export function runRoute(v) {
  if (v.phase !== 'sea') return { ok: false, reason: '海上でのみ使えます。' };
  if (!v.plannedRoute.length) return { ok: false, reason: '航路がありません。海図（C）を拡大してクリックで経由点を置いてください。' };
  if (isTrolling(v)) return { ok: false, reason: '曳縄中は、この航路に沿って曳いています。' };
  if (isLonglining(v)) return { ok: false, reason: v.op.kind === 'set' ? '投縄中です。' : '揚げ縄中です。' };
  if (v.autopilot && v.autopilot.kind === 'return' && v.flags.dayEnd) return { ok: false, reason: '帰港中です。' };
  const chk = checkRoutePoints(v.plannedRoute, v.boat);
  if (!chk.ok) return chk;
  if (isOperating(v)) {
    if (v.op.state === 'running') requestStop(v.op, 'move');
    v.after = 'route';
    say(v, '仕掛けを回収してから、航路に沿って移動します。');
    return { ok: true };
  }
  v.autopilot = { kind: 'route', route: v.plannedRoute.map((p) => ({ ...p })), leg: 0 };
  say(v, `航路に沿って移動します（経由点${v.plannedRoute.length}・移動補助。操船すると取り消し）。`);
  return { ok: true };
}

/** 流し直し (一本釣り): retrieve, run back up to where this drift started, and start again. */
export function redrift(v) {
  if (isTrolling(v) || (!isOperating(v) && v.method === 'troll')) return { ok: false, reason: '曳縄では流し直しの代わりに航路を変えます（海図 C で経由点を指定）。' };
  if (isLonglining(v) || (!isOperating(v) && v.method === 'longline')) return { ok: false, reason: '延縄に流し直しはありません。縄を張る場所は海図（C）で決めます。' };
  if (isOperating(v)) {
    if (v.op.state === 'running') requestStop(v.op, 'redrift');
    v.after = 'redrift';
    v.redriftTarget = { ...v.op.start };
    say(v, '回収して、流し始めた地点へ戻ります。');
    return { ok: true };
  }
  const last = [...v.logs].reverse().find((l) => l.methodId === v.method) || [...v.logs].reverse().find((l) => METHODS[l.methodId] && METHODS[l.methodId].drift);
  if (!last) return { ok: false, reason: 'まだ流した地点がありません。' };
  v.autopilot = { kind: 'redrift', route: [{ ...last.start }], leg: 0 };
  say(v, '前回流し始めた地点へ戻ります。');
  return { ok: true };
}

export function returnToPort(v, forced = false, { direct = false } = {}) {
  if (v.phase !== 'sea') return { ok: false, reason: 'すでに港にいます。' };
  // the player's choice (走って帰る／すぐ港へ); a return that waits for the gear to come up passes through here again with forced = true
  if (!forced) v.directHome = !!direct;
  if (isLonglining(v)) {
    v.after = 'return';
    if (v.op.kind === 'set') v.afterSetHaul = true;
    say(v, v.op.kind === 'set' ? '縄を張り終えたら、そのまま揚げて帰港します。' : '揚げ終えたら帰港します。');
    return { ok: true };
  }
  if (isOperating(v)) {
    if (v.op.state === 'running') requestStop(v.op, forced ? 'day_end' : 'return');
    v.after = 'return';
    say(v, '回収してから帰港します。');
    return { ok: true };
  }
  if (lineInWater(v)) {
    // the line is never left behind: haul it first, then go home
    say(v, '縄を揚げてから帰港します。');
    return haulLongline(v, 'return');
  }
  if (v.directHome && !(v.flags && v.flags.dayEnd)) return sailDirect(v);
  v.directHome = false;
  v.autopilot = { kind: 'return', route: routeToPort(v.boat), leg: 0 };
  if (!forced) say(v, '港へ向かいます（移動補助）。操船するといつでも取り消せます。');
  return { ok: true };
}

/** Seconds the boat needs to settle in at the dock on top of the run itself (slowing down, stopping). */
const DIRECT_EXTRA_S = 40;

/** How far and how long the way home is from where the boat is (the run at full throttle): {distM, seconds}. */
export function returnEstimate(v) {
  let L = 0;
  let p = { x: v.boat.x, y: v.boat.y };
  for (const q of routeToPort(v.boat)) {
    L += Math.hypot(q.x - p.x, q.y - p.y);
    p = q;
  }
  const model = boatModel(v);
  const vmax = model.speeds[model.steps.full];
  return { distM: L, seconds: L / vmax + DIRECT_EXTRA_S };
}

/**
 * すぐ港へ: the same trip home without the run being played — the same time passes and the same fuel is used (the distance
 * counts), but nothing is seen on the way (no sounder columns, no depth mapping, no sightings). The sea is a function of the
 * clock, so it simply is where it would have been at the dock.
 */
function sailDirect(v) {
  v.directHome = false;
  const { distM, seconds } = returnEstimate(v);
  v.world.time += seconds;
  v.boat.distance += distM;
  v.autopilot = null;
  v.plannedRoute = [];
  v.boat.throttle = boatModel(v).steps.stop;
  v.boat.rudder = 0;
  v.boat.speed = 0;
  v.boat.x = PORT.dock.x;
  v.boat.y = PORT.dock.y + 20;
  v.track.push({ x: v.boat.x, y: v.boat.y, t: v.world.time });
  v.nextTrackT = v.world.time + SIM.TRACK_EVERY_S;
  v.phase = 'docked';
  say(v, `帰港しました（すぐ港へ・${Math.round(seconds / 60)}分）。水揚げします。`);
  return { ok: true, direct: true, seconds, distM };
}

export function nearPort(v) {
  return Math.hypot(v.boat.x - PORT.entrance.x, v.boat.y - PORT.entrance.y) < PORT.approachRadius;
}

function finishOperation(v) {
  const op = v.op;
  v.op = null;
  v.boat.speedOverride = null;
  v.boat.throttle = boatModel(v).steps.stop;
  v.boat.rudder = 0;
  const after = v.after;
  v.after = null;
  if (op.methodId === 'longline' && op.kind === 'set') {
    // the line now soaks; the log is written when it is hauled
    v.line.setStats = op.stats;
    v.line.setS = op.endT - op.startT;
    const free = freeLines(v);
    say(v, `${v.equip.lineCount > 1 ? `${lineNo(v, v.line)}番の縄の` : ''}投縄完了（${v.equip.longline.hooks}本・${areaNameAt(v.line.end.x, v.line.end.y)}）。浸けている間は自由に動けます。揚げるときは「揚げ縄」（L）。${free > 0 ? `残りの縄はあと${free}本。別の場所にも張れます。` : ''}`);
    emit(v, { type: 'lineSet', lineId: v.line.id });
    if (after === 'return' || v.afterSetHaul) {
      v.afterSetHaul = false;
      haulLongline(v, 'return');
    }
    return;
  }
  const log = op.methodId === 'longline' ? makeLonglineLog(v, op, v.line) : makeOperationLog(v, op);
  v.logs.push(log);
  const mins = Math.round(log.durationS / 60);
  const unit = SPECIES[op.species].unit;
  if (op.methodId === 'longline') say(v, `揚げ縄終了：浸け${log.longline.soakMin}分、${log.count}${unit}（${log.kg.toFixed(1)}kg）。${log.released ? `（リリース${log.released}尾）` : ''}`);
  else say(v, `操業終了：${mins}分で${log.count}${unit}（${log.kg.toFixed(1)}kg）。${endReasonText(log.endReason)}${log.released ? `（リリース${log.released}尾）` : ''}`);
  emit(v, { type: 'opEnded', logId: log.id });
  if (log.endReason === 'hold_full') {
    const left = Math.max(0, v.capacityKg - v.hold.kg).toFixed(1);
    if (op.holdStopWhy === 'streak') say(v, `魚倉に入る大きさの魚が掛からないので、操業を止めました（残り${left}kg）。帰港して水揚げしましょう。`, 'warn');
    else say(v, `魚倉が満杯です（残り${left}kgでは、この魚は入りません）。帰港して水揚げしましょう。`, 'warn');
  }
  if (after === 'redrift') v.autopilot = { kind: 'redrift', route: [v.redriftTarget], leg: 0 };
  else if (after === 'route') runRoute(v);
  else if (after === 'haul') {
    const n = v.haulNext;
    v.haulNext = null;
    haulLongline(v, null, n);
  }
  else if (after === 'return') returnToPort(v, true);
}

export function endReasonText(r) {
  return (
    {
      player: '',
      redrift: '流し直します。',
      return: '帰港します。',
      day_end: '時間切れで終了。',
      hold_full: '魚倉が満杯になりました。',
      haul: '縄を揚げに向かいます。',
      move: '航路に沿って移動します。',
      no_bait: '活きエサのアジがなくなりました。',
    }[r] || ''
  );
}

export function conditionsSnapshot(v) {
  const t = v.world.time;
  const c = currentAt(v.world.cond, t, v.boat.x, v.boat.y);
  const w = windAt(v.world.cond, t);
  return {
    t,
    tideName: v.world.cond.tideName,
    current: { x: round2(c.x), y: round2(c.y), speed: round2(Math.hypot(c.x, c.y)) },
    wind: { x: round2(w.x), y: round2(w.y), speed: round2(Math.hypot(w.x, w.y)) },
    waterTemp: v.world.cond.waterTemp,
  };
}

function round2(x) {
  return Math.round(x * 100) / 100;
}

function round1(x) {
  return x == null ? null : Math.round(x * 10) / 10;
}

function makeOperationLog(v, op) {
  const st = op.stats;
  const log = {
    id: op.id,
    voyageId: v.id,
    day: v.day,
    methodId: op.methodId,
    species: op.species,
    startT: op.startT,
    endT: op.endT,
    durationS: Math.round(op.endT - op.startT),
    start: { x: Math.round(op.start.x), y: Math.round(op.start.y) },
    end: { x: Math.round(op.end.x), y: Math.round(op.end.y) },
    area: areaNameAt(op.start.x, op.start.y),
    bottom: { min: round1(st.bottomMin), max: round1(st.bottomMax) },
    tana: { min: round1(st.tanaMin), max: round1(st.tanaMax) },
    catches: { ...op.landed },
    count: op.landedCount,
    kg: Math.round(op.landedKg * 100) / 100,
    endReason: op.endReason,
    released: st.released || 0, // fish let go because they did not fit in the hold
    conditions: op.startConditions,
    sounder: {
      pings: st.pings,
      echoRatio: st.pings ? Math.round((st.echoPings / st.pings) * 100) / 100 : 0,
      maxEcho: Math.round(st.maxEcho * 100) / 100,
      echoDepth: st.echoPings ? round1(st.echoDepthSum / st.echoPings) : null,
    },
    gear: { boat: v.modelId, sounder: v.equip.sounderId, reel: v.equip.reelId, reels: v.equip.rigs.map((r) => r.reelId), troll: v.equip.trollId, rod: v.equip.rodId || null },
    level: op.level,
    plan: v.plan ? { key: v.plan.key, label: v.plan.label, basis: v.plan.basis } : null,
    crew: v.crew,
  };
  if (op.methodId === 'troll') {
    log.troll = { routeLength: Math.round(routeLength(op.route.points)), routeChanges: op.route.changes, towDistance: Math.round(st.towDistance) };
  }
  if (METHODS[op.methodId].targets) {
    // several species on one method (根魚): what came up of each, and the snags
    log.bySpecies = Object.fromEntries(Object.entries(op.landedBy || {}).map(([sp, c]) => [sp, { ...c }]));
    log.snags = st.snags || 0;
    log.lostFish = st.lostFish || 0;
    if (METHODS[op.methodId].liveBait) log.baits = st.baits || 0;
    if (METHODS[op.methodId].jig) log.jigsLost = st.jigsLost || 0;
    if (METHODS[op.methodId].lights) log.gathered = st.gathered || 0;
  }
  log.tags = logTags(log);
  return log;
}

/** One logbook record per longline: laid, soaked and hauled. */
function makeLonglineLog(v, op, set) {
  const hooks = set.hooks;
  const bottoms = hooks.map((h) => h.bottom);
  const zs = hooks.map((h) => h.z);
  const mid = hooks[Math.floor(hooks.length / 2)] || set.start;
  const ss = set.setStats || { pings: 0, echoPings: 0, maxEcho: 0, echoDepthSum: 0 };
  const hs = op.stats;
  const pings = ss.pings + hs.pings;
  const echoPings = ss.echoPings + hs.echoPings;
  const soakS = set.haulStartT - set.setEndT;
  const meanSoakS = hooks.length ? hooks.reduce((a, h) => a + (set.haulStartT - h.setT), 0) / hooks.length : 0;
  const log = {
    id: set.id,
    voyageId: v.id,
    day: v.day,
    methodId: 'longline',
    species: op.species,
    startT: set.startT,
    endT: op.endT,
    durationS: Math.round(op.endT - set.startT),
    start: { x: Math.round(set.start.x), y: Math.round(set.start.y) },
    end: { x: Math.round(set.end.x), y: Math.round(set.end.y) },
    area: areaNameAt(mid.x, mid.y),
    bottom: { min: round1(Math.min(...bottoms)), max: round1(Math.max(...bottoms)) },
    tana: { min: round1(Math.min(...zs)), max: round1(Math.max(...zs)) },
    catches: { ...op.landed },
    count: op.landedCount,
    kg: Math.round(op.landedKg * 100) / 100,
    endReason: op.endReason || 'player',
    released: set.released || 0,
    conditions: set.startConditions,
    sounder: {
      pings,
      echoRatio: pings ? Math.round((echoPings / pings) * 100) / 100 : 0,
      maxEcho: Math.round(Math.max(ss.maxEcho, hs.maxEcho) * 100) / 100,
      echoDepth: echoPings ? round1((ss.echoDepthSum + hs.echoDepthSum) / echoPings) : null,
    },
    gear: { boat: v.modelId, sounder: v.equip.sounderId, reel: v.equip.reelId, reels: v.equip.rigs.map((r) => r.reelId), troll: v.equip.trollId, longline: set.gearId, hauler: v.equip.haulerId },
    level: op.level,
    plan: set.plan || null,
    crew: v.crew,
    longline: {
      hooks: hooks.length,
      lineLength: Math.round(routeLength(hooks.map((h) => ({ x: h.x, y: h.y })))),
      soakMin: Math.round(soakS / 60),
      meanSoakMin: Math.round(meanSoakS / 60),
      setMin: Math.round((set.setS || 0) / 60),
      haulMin: Math.round((op.endT - op.startT) / 60),
      hooksWithFish: op.landedCount,
      fromEnd: op.fromEnd,
    },
  };
  // what came up of each fish (マダイ・アマダイ…): settlement and the records count by species
  log.bySpecies = Object.fromEntries(Object.entries(op.landedBy || {}).map(([sp, c]) => [sp, { ...c }]));
  if (!Object.keys(log.bySpecies).length) log.bySpecies = { [op.species]: { ...op.landed } };
  log.tags = logTags(log);
  return log;
}

/** Everything settlement needs from a finished voyage. */
export function summarizeVoyage(v) {
  const counts = {};
  for (const [sp, c] of Object.entries(v.hold.counts)) counts[sp] = { ...c };
  return {
    id: v.id,
    day: v.day,
    hold: { counts, kg: Math.round(v.hold.kg * 100) / 100, count: v.hold.count },
    logs: v.logs.map((l) => ({ ...l })),
    heard: v.heard.map((r) => ({ ...r })),
    distanceM: Math.round(v.boat.distance),
    fuelPerKm: boatModel(v).fuelPerKm,
    crew: v.crew,
    crewWage: v.crew ? CREW.wage : 0,
    baitUsed: v.baitUsed ? JSON.parse(JSON.stringify(v.baitUsed)) : {},
    jigsLost: v.logs.reduce((a, l) => a + (l.jigsLost || 0), 0),
    best: v.best ? JSON.parse(JSON.stringify(v.best)) : {},
    big: v.bigCatches ? v.bigCatches.map((b) => ({ ...b })) : [],
    jigPrice: EQUIPMENT.rod_jg1.rod.jigPrice,
    night: !!v.night,
    lightsLitS: Math.round(v.lightsLitS || 0),
    lightsFuelPerHour: (v.equip.lights && v.equip.lights.fuelPerHour) || 0,
    bathyCells: v.bathy && v.equip.sounder.mapping ? v.bathy.cells : {}, // (a sounder that cannot map keeps the depths for the day only)
    marks: v.obs.marks.map((m) => ({ ...m })),
    opSeconds: Math.round(v.opSeconds),
    plan: v.plan,
  };
}

/**
 * 棚の指定 (第4期): fix the layer for 一本釣り・泳がせ・落とし込み. mode 'auto' | 'bottom' | 'top' | 'echo';
 * value in m (bottom: above the bottom, top: depth of the sinker, echo: the echo's depth); drop: 落とし込み only,
 * how far above the bottom the bait is let down. Takes effect in a running operation at once.
 */
export const TANA_RANGE = { bottom: [0.5, 30], top: [2, 120], echo: [3, 120], drop: [1, 15] };
export function setTanaPref(v, methodId, patch) {
  if (!v.tanaPref) v.tanaPref = {};
  const cur = v.tanaPref[methodId] || { mode: 'auto', value: 3, drop: null };
  const next = { ...cur, ...patch };
  if (!['auto', 'bottom', 'top', 'echo'].includes(next.mode)) next.mode = 'auto';
  const [lo, hi] = TANA_RANGE[next.mode] || TANA_RANGE.bottom;
  next.value = Math.max(lo, Math.min(hi, Number.isFinite(next.value) ? next.value : 3));
  if (next.drop != null) next.drop = Math.max(TANA_RANGE.drop[0], Math.min(TANA_RANGE.drop[1], next.drop));
  v.tanaPref[methodId] = next;
  return next;
}
