// Balance check: average daily earnings of one method (see tools/econbot.mjs).
// Usage: node tools/econone.mjs <handline|negyo|oyogase|jigging|troll|longline|ika|otoshikomi> <days, e.g. 10,11,12> [level] [skiff_1|cruiser_2] [crew 0|1]
import { runDay } from './econbot.mjs';
const SL = { handline: {}, negyo: {}, oyogase: {}, troll: { stern_troll: 'troll_tr1' }, longline: { stern_troll: 'longline_ll1' }, ika: { roof_lights: 'lights_ld1' }, jigging: { rod_rack: 'rod_jg1' }, otoshikomi: {} };
const avgOf = (ok, k) => Math.round(ok.reduce((a, r) => a + r[k], 0) / Math.max(1, ok.length));
export function econRows(m, days, level = 1, boat = 'skiff_1', crew = 0) {
  return days.map((d) => { try { return runDay({ day: d, method: m, level, boat, crew, slots: boat === 'cruiser_2' && m === 'longline' ? { deck_longline: 'longline_ll1' } : SL[m] }); } catch (e) { return { day: d, error: e.message }; } });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [m, daysArg, lv, boatArg, crewArg] = process.argv.slice(2);
  const boat = boatArg || 'skiff_1';
  const crew = Number(crewArg || 0);
  const days = daysArg.split(',').map(Number);
  const level = Number(lv || 1);
  const rows = econRows(m, days, level, boat, crew);
  const ok = rows.filter((r) => r.net != null);
  const avg = (k) => avgOf(ok, k);
  console.log(m.padEnd(9), `Lv${level}`, boat, crew ? 'crew' : '', 'avg net', avg('net'), 'sales', avg('sales'), 'cost', avg('cost'), 'n', avg('n'), 'kg', avg('kg'), 'opH', (avg('opS') / 3600).toFixed(1), 'n/h', (avg('n') / Math.max(0.1, avg('opS') / 3600)).toFixed(1), '|', rows.map((r) => r.storm ? 'storm' : r.error ? 'ERR:' + r.error.slice(0, 40) : r.net).join(' '));
}
