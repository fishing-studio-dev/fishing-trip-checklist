/**
 * The schools that can show in a sonar beam: a wedge from (x0, y0) along the unit vector (sx, sy), `len` metres long, that
 * widens by `spread` metres a metre (the tangent of half the beam's width). Like echoCandidatesAlong, with the wedge's
 * width added. The list also carries how far along the beam its schools can reach: `lo`..`hi` (metres from the start).
 */
export function echoCandidatesInWedge(world, poses, x0, y0, sx, sy, len, spread) {
  const out = [];
  out.lo = Infinity;
  out.hi = -Infinity;
  const live = poses.live;
  const nLoop = live ? live.length : world.schools.length;
  for (let li = 0; li < nLoop; li++) {
    const i = live ? live[li] : li;
    const p = poses[i];
    if (p.stub) continue;
    const s = world.schools[i];
    const e = ECHO[s.species];
    if (e && e.kind === 'none') continue;
    const proj = (p.x - x0) * sx + (p.y - y0) * sy;
    const u = Math.max(0, Math.min(len, proj));
    const cx = x0 + u * sx - p.x;
    const cy = y0 + u * sy - p.y;
    const reach = 6 * s.sigmaH + 1;
    const lim = reach + spread * u;
    if (cx * cx + cy * cy > lim * lim) continue;
    out.push({ s, p, ts: e ? e.ts : 1 });
    if (proj - reach < out.lo) out.lo = proj - reach;
    if (proj + reach > out.hi) out.hi = proj + reach;
  }
  return out;
}
