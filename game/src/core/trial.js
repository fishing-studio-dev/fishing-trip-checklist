// 1日試遊: the best day of every ground, gathered into one day (see TRIAL in data.js).
// Pure: a function of the world seed only. Each ground (a named habitat or an open-sea square) keeps the one school that held
// the most fish on any scanned day; an open-sea square keeps its biggest day-fish school and its biggest squid school.
import { TRIAL } from './data.js';
import { calendarDays } from './calendar.js';
import { dayPlan } from './season.js';

const cache = new Map();

const total = (s) => (s.counts ? (s.counts.s || 0) + (s.counts.m || 0) + (s.counts.l || 0) : 0);
// an open-sea square keeps its biggest school of the day fish and its biggest squid school (the squid come by night)
const groundOf = (s) => (String(s.habitat || '').startsWith('open-') ? `${s.habitat}${s.species === 'kensaki' || s.species === 'yari' ? '-ika' : ''}` : s.id.replace(/^D\d+-/, ''));

/** The schools of the 1日試遊 day for this seed (a new array of new objects each call; the build itself is cached). */
export function trialPlan(seed) {
  const ck = `${seed}:${calendarDays()}`; // the schools of a day depend on the season length
  let base = cache.get(ck);
  if (!base) {
    const best = new Map();
    for (let d = TRIAL.scanFrom; d < TRIAL.scanFrom + TRIAL.scanDays; d++) {
      for (const s of dayPlan(seed, d).schools) {
        const g = groundOf(s);
        const have = best.get(g);
        if (!have || total(s) > total(have)) best.set(g, s);
      }
    }
    base = [...best].map(([g, s]) => ({ ...s, id: `T-${g}`, mood: { id: 'usual', k: 1 } }));
    cache.set(ck, base);
  }
  return { schools: base.map((s) => ({ ...s, a: { ...s.a }, b: s.b ? { ...s.b } : s.b, counts: { ...s.counts }, holdTo: s.holdTo ? { ...s.holdTo } : s.holdTo })), scripted: false, trial: true };
}
