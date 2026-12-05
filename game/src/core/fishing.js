// Automatic handline operation (自動操業: 投入 → タナ取り → 誘い/待ち → 合わせ → 回収 → 取り込み).
//
// Catch model (handover §6.1):
//   - Candidates: bites arise only where the hook depth overlaps school density
//     at the boat's position; bite expectation accumulates with game time
//     (no per-frame lottery). Empty water -> zero bites at any level (A04).
//   - Handling capacity: hooks per cycle and cycle time (drop, retrieve,
//     unhook, rebait). Level shortens handling (手際); equipment changes reel speed.
//   - Remaining fish: a bite reserves one fish from the school immediately.
//   - Hold: the fish are taken aboard one by one; one that does not fit in what is left of the hold is let go
//     (リリース: it goes back to its school), so the hold never goes over its capacity.
// => landed <= min(candidates, capacity, school remaining, hold space).
import { METHODS, skillForLevel, SPECIES, BAIT_SHAPES } from './data.js';
import { densityAt, posesAt, takeFish, returnFish, activityAt, schoolDensity, tidePhase } from './world.js';
import { depthAt, bottomIsRocky } from './sea.js';
import { readTana, readTanaNear } from './sounder.js';
import { rngNext } from './rng.js';
import { initHands, fillHands, takeHands, releaseHands } from './hands.js';

export function maxFishKg(species) {
  if (Array.isArray(species)) return Math.max(...species.map(maxFishKg));
  return Math.max(...Object.values(SPECIES[species].sizes).map((s) => s.kg));
}

/** The smallest fish (kg) of a species, or of the smallest of several. */
export function minFishKg(species) {
  if (Array.isArray(species)) return Math.min(...species.map(minFishKg));
  return Math.min(...Object.values(SPECIES[species].sizes).map((s) => s.kg));
}

/**
 * 取り込み: bring the fish aboard through ctx.keep (one by one; what does not fit in the hold is released back to its school).
 * Counts the releases in op.stats (and the streak of landings in which nothing fitted). Returns the fish that were kept.
 * `opts.quiet` keeps the per-landing release line out of the log (a longline haul tells the releases once, at the end).
 * Without ctx.keep (a bare test context) every fish goes in through ctx.onLand as before.
 */
export function takeAboard(op, ctx, fish, opts) {
  let kept = fish;
  let released = [];
  if (ctx.keep) ({ kept, released } = ctx.keep(fish, opts));
  else if (fish.length) ctx.onLand(fish);
  const st = op.stats;
  if (released.length) {
    st.released = (st.released || 0) + released.length;
    st.releasedKg = (st.releasedKg || 0) + released.reduce((a, f) => a + f.kg, 0);
  }
  if (kept.length) st.releaseStreak = 0;
  else if (released.length) st.releaseStreak = (st.releaseStreak || 0) + 1;
  return kept;
}

/** Releases in a row (landings in which no fish fitted) after which an operation gives up with 'hold_full'. */
export const RELEASE_STREAK_STOP = 5;

/**
 * After a landing: stop the operation when the hold has no room left for even the smallest fish it fishes for,
 * or when the last RELEASE_STREAK_STOP landings put nothing in. `op.holdStopWhy` tells the two apart for the message.
 */
export function checkHoldFull(op, ctx, species) {
  if (op.state !== 'running') return;
  if (ctx.capacityKg - ctx.hold.kg < minFishKg(species)) {
    op.holdStopWhy = 'room';
    requestStop(op, 'hold_full');
  } else if ((op.stats.releaseStreak || 0) >= RELEASE_STREAK_STOP) {
    op.holdStopWhy = 'streak';
    requestStop(op, 'hold_full');
  }
}

/** The species a hook-and-line method fishes for (one, or the 根魚 group). */
export function methodSpecies(method) {
  return method.targets || method.target;
}

/** Depth of hook k for a sinker at `tana` (hooks above the sinker). */
function hookDepthOf(method, tana, k) {
  return tana - (method.firstHook != null ? method.firstHook : 1.0) - k * method.hookSpacing;
}

/** The tana read from the sounder; with no echo, methods that fish mid water use their share of the depth. */
function readMethodTana(obs, method, maxDepth, bottom) {
  const r = readTana(obs, method, maxDepth);
  if (r.tana != null && r.source === 'bottom' && method.defaultFrac) r.tana = Math.min(maxDepth, bottom * method.defaultFrac + 1, bottom - 2);
  return r;
}

// 棚の指定（第4期）: the fisher may fix the layer for these methods — ctx.tanaPref = { mode, value, drop }.
//   mode 'auto' (the sounder's strongest echo, as before) | 'bottom' (value m above the bottom)
//   | 'top' (the sinker at value m depth) | 'echo' (the echo nearest value m, the layer picked on the sounder)
//   drop: 落とし込み only — how far above the bottom the bait is let down (m).
const TANA_METHODS = new Set(['handline', 'oyogase', 'otoshikomi']);
function tanaPrefOf(ctx, method) {
  const p = ctx && ctx.tanaPref;
  return p && TANA_METHODS.has(method.id) && p.mode && p.mode !== 'auto' ? p : null;
}

/** The tana to fish: the fisher's choice when there is one, else what the sounder shows. */
function methodTana(ctx, method, maxDepth, bottom) {
  const p = tanaPrefOf(ctx, method);
  if (!p) return readMethodTana(ctx.obs, method, maxDepth, bottom);
  if (p.mode === 'bottom') return { tana: Math.max(1, Math.min(maxDepth, bottom - p.value)), source: 'set' };
  if (p.mode === 'top') return { tana: Math.max(1, Math.min(p.value, bottom - 0.5, maxDepth)), source: 'set' };
  return readTanaNear(ctx.obs, method, maxDepth, p.value);
}

/** A tana that follows the bottom or a fixed depth while the line is fishing (null: the sounder decides). */
function heldTana(ctx, method, line, bottom) {
  const p = ctx && ctx.tanaPref;
  if (method.sabiki) return line.stage === 'down' && p && p.drop != null ? Math.max(1, Math.min(line.maxDepth, bottom - p.drop)) : null;
  const q = tanaPrefOf(ctx, method);
  if (!q || q.mode === 'echo') return null;
  return methodTana(ctx, method, line.maxDepth, bottom).tana;
}

/**
 * ジギング: how much the jig is worth to the fish at (x, y, z) — density of each
 * target school weighted by how readily that fish takes a jig (METHODS.jigging.appeal).
 */
function jigDensity(world, poses, method, x, y, z) {
  let total = 0;
  let best = null;
  let bestRho = 0;
  for (let i = 0; i < world.schools.length; i++) {
    const s = world.schools[i];
    const w = method.appeal[s.species];
    if (!w) continue;
    const rho = schoolDensity(s, poses[i], x, y, z) * w;
    if (rho <= 0) continue;
    total += rho;
    if (rho > bestRho) {
      bestRho = rho;
      best = i;
    }
  }
  return { total, best };
}

/** The top of a jig's sweep: 15–20 m up from the bottom, or up into an echo standing above that. */
function jigTop(obs, method, bottom, maxDepth) {
  const floor = Math.min(bottom - 1, maxDepth);
  let top = floor - method.sweep;
  const r = readTana(obs, method, maxDepth);
  if (r.source === 'echo' && r.echoDepth != null && r.echoDepth - 3 < top) top = r.echoDepth - 3;
  return Math.max(2, Math.min(top, floor - 4));
}

/** Where the sinker sits when it is kept just off the bottom (根魚釣り). */
function bottomTana(method, bottom, maxDepth) {
  return Math.max(1, Math.min(maxDepth, bottom - method.bottomLift));
}

/**
 * rigs: one per fitted reel, e.g. [{label:'右舷', reelId, reel}, {label:'左舷', ...}].
 * One fisher works all rigs: baiting, unhooking and hand-cranking need their
 * hands, so with two rigs those steps take turns (op.worker). Dropping,
 * waiting for bites and electric retrieval do not.
 */
export function createOperation({ id, voyageId, methodId, level, rigs, startT, x, y, hands = 1 }) {
  const method = METHODS[methodId];
  const skill = skillForLevel(level);
  const lines = rigs.map((r) => newLine(method, skill, r));
  const op = {
    id,
    voyageId,
    methodId,
    species: method.target,
    level,
    reelId: rigs[0].reelId,
    retrieveSpeed: lines[0].retrieveSpeed,
    maxDepth: lines[0].maxDepth,
    skill,
    state: 'running',
    endReason: null,
    startT,
    endT: null,
    start: { x, y },
    end: null,
    lines,
    landed: { s: 0, m: 0, l: 0 },
    landedBy: {}, // per species when the method fishes several (根魚): {kasago: {s, m, l}}
    landedKg: 0,
    landedCount: 0,
    landings: [], // {t, n, kg}
    stats: {
      pings: 0,
      echoPings: 0,
      maxEcho: 0,
      echoDepthSum: 0,
      tanaMin: null,
      tanaMax: null,
      bottomMin: null,
      bottomMax: null,
      bites: 0,
      cycles: 0,
      holdBlocked: 0, // (no longer counted: kept at 0 for old saves and logs)
      released: 0, // fish let go because they did not fit in the hold
      releasedKg: 0,
      releaseStreak: 0, // landings in a row in which nothing fitted
      lastTanaSource: null,
      snags: 0,
      lostFish: 0,
      baits: 0, // live baits put on (泳がせ: one アジ each)
      baitSwaps: 0, // tired baits changed without a bite
      jigsLost: 0, // ジギング: jigs lost to snags (bought again at settlement)
    },
  };
  initHands(op, hands);
  return op;
}

function newLine(method, skill, rig) {
  const hand = rig.reel.retrieve == null;
  return {
    label: rig.machine ? `${rig.label}（自動）` : rig.label,
    machine: rig.machine || null,
    reelId: rig.reelId,
    handReel: hand,
    bottomMode: !!method.bottomMode,
    liveBait: !!method.liveBait,
    jig: !!method.jig,
    snagAcc: 0,
    retrieveSpeed: hand ? skill.handRetrieve : rig.reel.retrieve,
    maxDepth: rig.reel.maxDepth,
    waiting: false,
    phase: 'prep',
    timer: rig.machine ? rig.machine.prep : skill.rebait,
    depth: 0,
    tana: null,
    target: null,
    tanaSource: null,
    hooks: Array.from({ length: method.hooks }, () => ({ fish: null, acc: 0 })),
    firstBiteT: null,
    sinceRetune: 0,
  };
}

/** Steps that need the fisher's hands (others run on their own; an automatic machine needs none). */
export function handlineNeedsHands(line) {
  if (line.machine) return false;
  return line.phase === 'prep' || line.phase === 'unhook' || line.phase === 'snag' || line.phase === 'fight' || line.phase === 'jig' || (line.phase === 'retrieve' && line.handReel);
}

export function fishOnLine(line) {
  return line.hooks.filter((h) => h.fish).map((h) => h.fish);
}

export function inFlightKg(op) {
  let kg = 0;
  for (const line of op.lines) for (const h of line.hooks) if (h.fish) kg += h.fish.kg;
  return kg;
}

export function requestStop(op, reason) {
  if (op.state !== 'running') return false;
  op.state = 'stopping';
  op.endReason = reason;
  return true;
}

/**
 * Advance the operation by dt. ctx = { world, boat, obs, hold, capacityKg, keep(fish[]) → { kept, released } (or onLand(fish[]) without it) }.
 */
export function stepOperation(op, ctx, dt) {
  if (op.state === 'ended') return;
  const method = METHODS[op.methodId];
  const targets = methodSpecies(method);
  const { world, boat } = ctx;
  const t = world.time;
  const bottom = depthAt(boat.x, boat.y);
  op.stats.bottomMin = op.stats.bottomMin == null ? bottom : Math.min(op.stats.bottomMin, bottom);
  op.stats.bottomMax = op.stats.bottomMax == null ? bottom : Math.max(op.stats.bottomMax, bottom);
  let poses = null;
  const stopping = op.state === 'stopping';
  fillHands(op);

  for (let li = 0; li < op.lines.length; li++) {
    const line = op.lines[li];
    if (stopping && line.phase === 'prep') line.phase = 'idle';
    // the hands on deck: the steps that need them take turns when all hands are busy
    if (handlineNeedsHands(line) && !takeHands(op, li)) {
      line.waiting = true;
      continue;
    }
    line.waiting = false;
    switch (line.phase) {
      case 'prep': {
        line.timer -= dt;
        if (stopping) {
          line.phase = 'idle';
          break;
        }
        if (line.timer <= 0) {
          if (method.liveBait) {
            // 泳がせ: a live アジ from the hold goes on the hook; none left → nothing to fish with
            if (!ctx.takeBait || !ctx.takeBait(method.liveBait)) {
              line.phase = 'idle';
              op.noBait = true;
              break;
            }
            op.stats.baits += 1;
            line.baitT = 0;
          }
          if (method.bottomMode) {
            // 根魚釣り: down to the bottom, then the sinker is kept just off it
            setTana(op, line, { tana: bottomTana(method, bottom, line.maxDepth), source: 'bottom' });
            line.phase = 'drop';
            break;
          }
          if (method.jig) {
            // ジギング: the jig goes all the way down first
            setTana(op, line, { tana: Math.min(bottom - 1, line.maxDepth), source: 'bottom' });
            line.phase = 'drop';
            break;
          }
          if (method.sabiki) line.stage = 'bait'; // 落とし込み: first into the bait school
          const r = methodTana(ctx, method, line.maxDepth, bottom);
          if (r.tana == null) break; // no sounder reading yet
          setTana(op, line, r);
          line.phase = 'drop';
        }
        break;
      }
      case 'fight': {
        // やり取り: a big fish is played (hands busy) before it can be wound up
        line.timer -= dt;
        if (line.timer <= 0) line.phase = 'retrieve';
        break;
      }
      case 'snag': {
        // 根掛かり: the line is cut and a new rig tied on (hands needed)
        line.timer -= dt;
        if (line.timer <= 0) {
          line.bolt = false;
          if (stopping) line.phase = 'idle';
          else {
            line.phase = 'prep';
            line.timer = line.machine ? line.machine.prep : op.skill.rebait;
          }
        }
        break;
      }
      case 'drop': {
        if (stopping) {
          line.phase = 'retrieve';
          break;
        }
        line.tana = method.bottomMode ? bottomTana(method, bottom, line.maxDepth) : method.jig ? Math.min(bottom - 1, line.maxDepth) : Math.min(line.tana, bottom - 0.5, line.maxDepth);
        line.depth += op.skill.dropSpeed * (method.jig ? 1.3 : 1) * dt; // a metal jig sinks faster than a bait rig
        if (line.depth >= line.tana) {
          line.depth = line.tana;
          if (method.jig) {
            line.phase = 'jig';
            line.dir = -1;
            line.sweepTop = jigTop(ctx.obs, method, bottom, line.maxDepth);
            line.hooks[0].acc = rngNext(world.rng) * 0.5;
            break;
          }
          if (method.sabiki && line.stage === 'bait') {
            line.phase = 'sabiki';
            line.sabikiT = 0;
            line.sabikiRetuneT = 0;
            break;
          }
          if (method.sabiki) line.baitT = 0;
          line.phase = 'fish';
          line.sinceRetune = 0;
          for (const h of line.hooks) h.acc = rngNext(world.rng) * 0.6;
          if (method.bottomMode && !line.snagSeeded) {
            // where in the snag cycle this rig starts (once; it carries over between drops)
            line.snagAcc = rngNext(world.rng) * 0.6;
            line.snagSeeded = true;
          }
        }
        break;
      }
      case 'sabiki': {
        // 落とし込み: the sabiki hangs in the bait layer until bait hook on (a fast stream packs them)
        if (stopping) {
          line.phase = 'retrieve';
          break;
        }
        const sb = method.sabiki;
        if (!poses) poses = posesAt(world, world.time, { x: boat.x, y: boat.y, r: 120 });
        const d = densityAt(world, boat.x, boat.y, line.depth, poses, sb.species);
        line.sabikiT += dt;
        // look at the sounder again every retuneS: bait that shows up in another layer later is followed (unless the fisher fixed the tana)
        line.sabikiRetuneT = (line.sabikiRetuneT || 0) + dt;
        if (line.sabikiRetuneT >= sb.retuneS && line.hooks[0].acc < 1) {
          line.sabikiRetuneT = 0;
          if (!tanaPrefOf(ctx, method)) {
            const rr = methodTana(ctx, method, line.maxDepth, bottom);
            if (rr.tana != null && Math.abs(rr.tana - line.depth) >= 2) {
              setTana(op, line, rr);
              line.target = Math.min(rr.tana, bottom - 0.5, line.maxDepth);
              line.returnPhase = 'sabiki';
              line.phase = 'adjust';
              break;
            }
          }
        }
        if (d.total > 0 && d.best != null) {
          const tp = tidePhase(world.cond, t, boat.x, boat.y);
          const stream = 1 + Math.min(1, tp.speed / sb.fastStream);
          // how the bait stands: a column rising from the bottom hooks best, a thin band or scattered bait poorly
          const shape = poses[d.best] && poses[d.best].shape;
          const shapeK = shape && BAIT_SHAPES[shape] ? BAIT_SHAPES[shape].sabiki : 1;
          // the bait's own appetite (tide, light, water, mood of the day): the same bait takes the sabiki well at one hour, hardly at another
          const baitAct = activityAt(world, world.schools[d.best], t);
          line.hooks[0].acc += sb.rateMax * stream * shapeK * baitAct * (d.total / (d.total + sb.half)) * dt;
        }
        if (line.hooks[0].acc >= 1) {
          const bait = takeFish(world, d.best);
          line.hooks[0].acc = 0;
          if (bait) {
            line.bait = bait; // on the hook as live bait (not landed: it goes down to the big fish)
            op.stats.baits += 1;
            line.stage = 'down';
            const drop = ctx.tanaPref && ctx.tanaPref.drop != null ? ctx.tanaPref.drop : method.offBottom;
            setTana(op, line, { tana: Math.max(line.depth, Math.min(bottom - drop, line.maxDepth)), source: 'bottom' });
            line.phase = 'drop';
            break;
          }
        }
        if (line.sabikiT >= sb.giveUp) {
          // no bait here: look at the sounder again for the bait layer
          line.sabikiT = 0;
          const r = methodTana(ctx, method, line.maxDepth, bottom);
          if (r.tana != null) {
            line.tana = r.tana;
            line.depth = Math.min(line.depth, bottom - 0.5);
            line.target = r.tana;
          }
          op.stats.sabikiMiss = (op.stats.sabikiMiss || 0) + 1;
        }
        break;
      }
      case 'adjust': {
        if (stopping) {
          line.phase = 'retrieve';
          break;
        }
        const dir = Math.sign(line.target - line.depth);
        line.depth += dir * op.skill.dropSpeed * dt;
        if ((dir >= 0 && line.depth >= line.target) || (dir < 0 && line.depth <= line.target)) {
          line.depth = line.target;
          line.tana = line.target;
          line.phase = line.returnPhase || 'fish';
          line.returnPhase = null;
          line.sinceRetune = 0;
          if (line.phase === 'sabiki') line.sabikiRetuneT = 0;
        }
        break;
      }
      case 'fish': {
        if (method.bottomMode) {
          // 底取り: the rig follows the bottom up and down as the boat drifts over the rocks
          line.tana = bottomTana(method, bottom, line.maxDepth);
          line.depth = line.tana;
          trackTana(op, line.tana, 'bottom');
          // 根掛かり on hard bottom (only when the sinker is down near it)
          if (!stopping && line.tana >= bottom - method.bottomLift - 0.05 && bottomIsRocky(boat.x, boat.y)) {
            line.snagAcc = (line.snagAcc || 0) + method.snagRate * op.skill.snagMul * dt;
            if (line.snagAcc >= 1) {
              line.snagAcc = 0;
              for (const h of line.hooks) {
                if (h.fish) {
                  returnFish(world, h.fish); // the fish on the hooks are lost with the rig
                  op.stats.lostFish += 1;
                  h.fish = null;
                }
              }
              line.firstBiteT = null;
              op.stats.snags += 1;
              line.depth = 0;
              line.phase = 'snag';
              line.timer = op.skill.rerig;
              break;
            }
          }
        } else if (line.tana > bottom - 0.5) {
          // the sinker follows the bottom when the boat drifts over shallower ground
          line.tana = Math.max(1, bottom - 0.5);
          line.depth = line.tana;
        }
        // a tana the fisher fixed (底から／上から) is kept: small corrections at once, a big change by letting out or reeling in
        if (!method.bottomMode && !method.jig) {
          const want = heldTana(ctx, method, line, bottom);
          if (want != null && Math.abs(want - line.tana) > 0.3) {
            if (Math.abs(want - line.tana) <= 3) {
              line.tana = want;
              line.depth = want;
              trackTana(op, want, 'set');
            } else {
              line.target = want;
              line.tanaSource = 'set';
              trackTana(op, want, 'set');
              line.phase = 'adjust';
              break;
            }
          }
        }
        if (!poses) poses = posesAt(world, world.time, { x: boat.x, y: boat.y, r: 120 });
        let anyFish = false;
        let allFull = true;
        let bolted = false;
        for (let k = 0; k < line.hooks.length; k++) {
          const h = line.hooks[k];
          if (h.fish) {
            anyFish = true;
            continue;
          }
          allFull = false;
          if (stopping) continue;
          const hookDepth = hookDepthOf(method, line.tana, k);
          if (hookDepth < 0.5) continue;
          const d = densityAt(world, boat.x, boat.y, hookDepth, poses, targets);
          if (d.total <= 0 || d.best == null) continue;
          const act = activityAt(world, world.schools[d.best], t);
          const lambda = method.biteRateMax * (method.actPow ? Math.pow(act, method.actPow) : act) * (d.total / (d.total + method.densityHalf));
          h.acc += lambda * dt;
          if (h.acc >= 1) {
            const fish = takeFish(world, d.best);
            if (!fish) continue;
            h.fish = fish;
            h.acc -= 1;
            line.bait = null; // eaten
            anyFish = true;
            op.stats.bites += 1;
            (op.biteTimes || (op.biteTimes = [])).push(t);
            if (op.biteTimes.length > 400) op.biteTimes.shift();
            if (line.firstBiteT == null) line.firstBiteT = t;
            // 根に潜られる: a big rock fish (クエ) dives back into its hole and breaks the line
            const bolt = SPECIES[fish.species].bolt || (method.rockCut && bottomIsRocky(boat.x, boat.y) ? method.rockCut : 0);
            if (bolt && rngNext(world.rng) < (method.fight && SPECIES[fish.species].bolt ? bolt * 0.5 : bolt)) {
              bolted = true;
              break;
            }
          }
        }
        if (bolted) {
          for (const hk of line.hooks) {
            if (hk.fish) {
              returnFish(world, hk.fish); // the fish on the hooks go back with the rig
              op.stats.lostFish += 1;
              hk.fish = null;
            }
          }
          op.stats.bolts = (op.stats.bolts || 0) + 1;
          line.bolt = true;
          line.firstBiteT = null;
          line.depth = 0;
          line.phase = 'snag';
          line.timer = op.skill.rerig;
          break;
        }
        if (stopping) {
          line.phase = 'retrieve';
          break;
        }
        if (anyFish && method.fight) {
          const kg = fishOnLine(line).reduce((a, f) => a + f.kg, 0);
          line.phase = 'fight';
          line.timer = op.skill.fight * Math.sqrt(kg / 6);
          break;
        }
        if (anyFish && (allFull || t - line.firstBiteT >= method.oiWait)) {
          line.phase = 'retrieve';
          break;
        }
        if ((method.liveBait || method.sabiki) && !anyFish) {
          // a live bait tires: change it for a fresh one after a while
          line.baitT = (line.baitT || 0) + dt;
          if (line.baitT >= method.baitLife) {
            op.stats.baitSwaps += 1;
            line.phase = 'retrieve';
            break;
          }
        }
        const fixed = tanaPrefOf(ctx, method);
        if (!anyFish && !method.sabiki && !(fixed && fixed.mode !== 'echo')) {
          line.sinceRetune += dt;
          if (line.sinceRetune >= method.retuneAfter) {
            line.sinceRetune = 0;
            const r = methodTana(ctx, method, line.maxDepth, bottom);
            if (r.tana != null && Math.abs(r.tana - line.tana) > 2.5) {
              line.target = Math.min(r.tana, bottom - 0.5);
              line.tanaSource = r.source;
              trackTana(op, line.target, r.source);
              line.phase = 'adjust';
            }
          }
        }
        break;
      }
      case 'jig': {
        // ジギング: jerk the jig up through the sweep, let it fall back to the bottom, again and again
        if (stopping) {
          line.phase = 'retrieve';
          break;
        }
        const floor = Math.min(bottom - 1, line.maxDepth);
        if (line.dir < 0) {
          line.depth -= method.jerkSpeed * (line.handReel ? 1 : 1.4) * dt;
          if (line.depth <= line.sweepTop) {
            line.depth = line.sweepTop;
            line.dir = 1;
          }
        } else {
          line.depth += op.skill.dropSpeed * 1.3 * dt;
          if (line.depth >= floor) {
            line.depth = floor;
            line.dir = -1;
            line.sweepTop = jigTop(ctx.obs, method, bottom, line.maxDepth);
            trackTana(op, line.sweepTop, 'jig');
            // the jig touched the bottom: on rock it can snag and be lost
            if (bottomIsRocky(boat.x, boat.y) && rngNext(world.rng) < method.snagPerTouch * op.skill.snagMul) {
              op.stats.snags += 1;
              op.stats.jigsLost += 1;
              line.depth = 0;
              line.phase = 'snag';
              line.timer = op.skill.rerig;
              break;
            }
          }
        }
        line.tana = line.depth;
        const h = line.hooks[0];
        if (!poses) poses = posesAt(world, world.time, { x: boat.x, y: boat.y, r: 120 });
        const d = jigDensity(world, poses, method, boat.x, boat.y, line.depth);
        if (d.total > 0 && d.best != null) {
          const act = activityAt(world, world.schools[d.best], t);
          h.acc += method.biteRateMax * act * (d.total / (d.total + method.densityHalf)) * dt;
          if (h.acc >= 1) {
            const fish = takeFish(world, d.best);
            if (fish) {
              h.fish = fish;
              h.acc -= 1;
              op.stats.bites += 1;
              (op.biteTimes || (op.biteTimes = [])).push(t);
              if (op.biteTimes.length > 400) op.biteTimes.shift();
              line.firstBiteT = t;
              line.phase = 'fight';
              line.timer = op.skill.fight * Math.sqrt(fish.kg / 6);
            }
          }
        }
        break;
      }
      case 'retrieve': {
        line.depth -= line.retrieveSpeed * dt;
        if (line.depth <= 0) {
          line.depth = 0;
          line.phase = 'unhook';
          line.timer = fishOnLine(line).length * (line.machine ? line.machine.unhook : op.skill.unhook);
        }
        break;
      }
      case 'unhook': {
        line.timer -= dt;
        if (line.timer <= 0) {
          const fish = fishOnLine(line);
          if (fish.length) {
            const kept = takeAboard(op, ctx, fish); // what does not fit in the hold is released (only the fish kept are counted)
            if (kept.length) {
              let kg = 0;
              for (const f of kept) {
                op.landed[f.size] += 1;
                if (!op.landedBy[f.species]) op.landedBy[f.species] = { s: 0, m: 0, l: 0 };
                op.landedBy[f.species][f.size] += 1;
                kg += f.kg;
              }
              op.landedKg += kg;
              op.landedCount += kept.length;
              op.landings.push({ t, n: kept.length, kg });
            }
            checkHoldFull(op, ctx, targets);
          }
          for (const h of line.hooks) h.fish = null;
          line.firstBiteT = null;
          op.stats.cycles += 1;
          if (op.state === 'stopping') {
            line.phase = 'idle';
          } else {
            line.phase = 'prep';
            line.timer = line.machine ? line.machine.prep : op.skill.rebait;
          }
        }
        break;
      }
      default:
        break;
    }
    // just stepped into a hand job: take hands if free, otherwise wait in turn; done: pass them on
    if (handlineNeedsHands(line)) {
      if (!takeHands(op, li)) line.waiting = true;
    } else releaseHands(op, li);
  }

  if (op.state === 'running' && op.noBait && op.lines.every((l) => l.phase === 'idle')) {
    requestStop(op, 'no_bait');
  }
  if (op.state === 'stopping' && op.lines.every((l) => l.phase === 'idle')) {
    op.state = 'ended';
    op.endT = t;
    op.end = { x: boat.x, y: boat.y };
  }
}

function setTana(op, line, r) {
  line.tana = r.tana;
  line.tanaSource = r.source;
  trackTana(op, r.tana, r.source);
}

function trackTana(op, tana, source) {
  op.stats.tanaMin = op.stats.tanaMin == null ? tana : Math.min(op.stats.tanaMin, tana);
  op.stats.tanaMax = op.stats.tanaMax == null ? tana : Math.max(op.stats.tanaMax, tana);
  op.stats.lastTanaSource = source;
}

/** Fish landed per minute over the last `window` game seconds. */
export function recentPace(op, t, window = 600) {
  let n = 0;
  let kg = 0;
  for (const l of op.landings) {
    if (t - l.t <= window) {
      n += l.n;
      kg += l.kg;
    }
  }
  const span = Math.min(window, Math.max(1, t - op.startT));
  return { n, kg, perMin: (n / span) * 60, span };
}

/** Human label for the current state of a line (for the HUD). */
export function linePhaseLabel(line) {
  if (line.waiting) return `手が空くのを待っている（${{ prep: '餌付け', unhook: '取り込み', retrieve: '巻上げ', snag: '仕掛けの付け直し', fight: 'やり取り' }[line.phase] || line.phase}）`;
  switch (line.phase) {
    case 'prep':
      return line.liveBait ? '活きアジを針に付ける' : line.jig ? 'ジグの準備' : line.stage ? 'サビキの準備' : '餌付け・準備';
    case 'drop':
      if (line.stage === 'down') return `ベイトを付けたまま底へ ${line.depth.toFixed(0)}m / ${line.tana.toFixed(0)}m`;
      if (line.stage === 'bait') return `サビキをベイトの層へ ${line.depth.toFixed(0)}m / ${line.tana.toFixed(0)}m`;
      return `投入中 ${line.depth.toFixed(0)}m / タナ${line.tana.toFixed(0)}m`;
    case 'sabiki':
      return `サビキでベイトが掛かるのを待つ 水深${line.depth.toFixed(0)}m`;
    case 'adjust':
      return `タナ調整 ${line.depth.toFixed(0)}m → ${line.target.toFixed(0)}m`;
    case 'fish': {
      const n = fishOnLine(line).length;
      if (line.bottomMode) return n ? `掛かった！根から引き離す（${n}尾）` : `底を切って待つ 水深${line.tana.toFixed(0)}m`;
      if (line.liveBait) return `活きアジを泳がせて待つ タナ${line.tana.toFixed(0)}m（エサ${Math.floor((line.baitT || 0) / 60)}分）`;
      if (line.stage === 'down') return `ベイトを付けたまま底で待つ 水深${line.tana.toFixed(0)}m（エサ${Math.floor((line.baitT || 0) / 60)}分）`;
      return n ? `アタリ！追い食い待ち（${n}尾）` : `誘い中 タナ${line.tana.toFixed(0)}m`;
    }
    case 'jig':
      return line.dir < 0 ? `しゃくり上げ ${line.depth.toFixed(0)}m（${line.sweepTop != null ? line.sweepTop.toFixed(0) : '—'}mまで）` : `フォール ${line.depth.toFixed(0)}m（底まで）`;
    case 'snag':
      if (line.bolt) return '大物に根に潜られて糸を切られた。仕掛けを付け直し';
      return line.jig ? '根掛かり：ジグを失った。新しいジグを結び直し' : '根掛かり：糸を切って仕掛けを付け直し';
    case 'fight':
      return `掛かった！やり取り中（${fishOnLine(line).map((f) => f.kg.toFixed(0)).join('・')}kg級）`;
    case 'retrieve':
      return `回収中 ${line.depth.toFixed(0)}m（${fishOnLine(line).length}尾）`;
    case 'unhook':
      return `取り込み（${fishOnLine(line).length}尾）`;
    case 'idle':
      return '仕掛け回収済み';
    default:
      return line.phase;
  }
}
