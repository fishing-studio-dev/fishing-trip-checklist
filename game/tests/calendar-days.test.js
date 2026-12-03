// PLAN_R13 段3: the calendar is computed from the length of a season (15, 6 or 5 game days).
// With 15 (the default) nothing changes; with 6 or 5 the seasons, tides, water, weather and the
// schools' stays all keep their meaning. configureCalendar() is global state: every test puts it back.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { configureCalendar, calendarDays, scaleDays, SEASON_DAYS, YEAR_DAYS, calendarOf, dateOf, yearDay, realDayOfYear, sunTimes } from '../src/core/calendar.js';
import { tideOfDay, weatherOf, seasonOf, makeDayConditions } from '../src/core/sea.js';
import { dayPlan } from '../src/core/season.js';
import { almanacOf } from '../src/core/almanac.js';
import { TIDE_CYCLES, TIDE_OFFSETS, HW_STEP, TIDE_PERIOD } from '../src/core/data.js';
import { trialPlan } from '../src/core/trial.js';

after(() => configureCalendar(15));

/** Run fn with the calendar set to n, and always restore 15. */
function withDays(n, fn) {
  configureCalendar(n);
  try {
    return fn();
  } finally {
    configureCalendar(15);
  }
}

const LENGTHS = [15, 6, 5];
const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];

test('configureCalendar accepts 15, 6 and 5 only; the exports follow it (live bindings)', () => {
  assert.equal(SEASON_DAYS, 15);
  assert.equal(YEAR_DAYS, 60);
  for (const n of LENGTHS) {
    withDays(n, () => {
      assert.equal(SEASON_DAYS, n);
      assert.equal(YEAR_DAYS, 4 * n);
      assert.equal(calendarDays(), n);
    });
  }
  for (const bad of [0, 7, 10, 30, -5, null, undefined, '5', NaN]) {
    withDays(bad, () => {
      assert.equal(SEASON_DAYS, 15);
      assert.equal(YEAR_DAYS, 60);
    });
  }
  assert.equal(SEASON_DAYS, 15, 'restored');
});

test('scaleDays turns a day count written for 15-day seasons into the current season (at least 1)', () => {
  for (const k of [1, 2, 3, 4, 5, 6, 7]) assert.equal(scaleDays(k), k, `15 days: ${k} stays`);
  withDays(6, () => assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(scaleDays), [1, 1, 1, 2, 2, 2, 3]));
  withDays(5, () => assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(scaleDays), [1, 1, 1, 1, 2, 2, 2]));
  for (const n of LENGTHS) withDays(n, () => assert.ok(scaleDays(0) >= 1 && scaleDays(1) >= 1));
});

test('the seasons turn every n days: 春→夏→秋→冬→春, and the year is 4n days', () => {
  for (const n of LENGTHS) {
    withDays(n, () => {
      for (let d = 1; d <= 3 * 4 * n; d++) {
        const c = calendarOf(d);
        const k = Math.floor((d - 1) / n);
        assert.equal(c.season, SEASON_ORDER[k % 4], `n=${n} day ${d}`);
        assert.equal(c.dayOfSeason, ((d - 1) % n) + 1);
        assert.equal(c.firstOfSeason, c.dayOfSeason === 1);
        assert.equal(yearDay(d), (d - 1) % (4 * n));
        assert.equal(c.year, Math.floor((d - 1) / (4 * n)) + 1);
        assert.equal(c.lastOfYear, yearDay(d) === 4 * n - 1);
      }
      // はじめ / なかば / おわり: thirds of the season, all three used
      const parts = new Set();
      for (let d = 1; d <= n; d++) parts.add(calendarOf(d).part);
      assert.deepEqual([...parts], ['はじめ', 'なかば', 'おわり'].filter((p) => parts.has(p)));
      assert.equal(parts.size, 3, `n=${n}`);
      assert.equal(calendarOf(1).part, 'はじめ');
      assert.equal(calendarOf(n).part, 'おわり');
    });
  }
});

test('15 days: the date and the labels are exactly as before', () => {
  assert.deepEqual({ month: dateOf(1).month, date: dateOf(1).date }, { month: 4, date: 1 });
  assert.deepEqual({ month: dateOf(2).month, date: dateOf(2).date }, { month: 4, date: 7 });
  assert.deepEqual({ month: dateOf(60).month, date: dateOf(60).date }, { month: 3, date: 25 });
  assert.equal(calendarOf(1).label, '春 1日目（4月1日ごろ）');
  assert.equal(calendarOf(1).dateLabel, '4月1日ごろ');
  assert.equal(calendarOf(16).label, '夏 1日目（7月1日ごろ）');
  assert.equal(realDayOfYear(1), 94);
  assert.equal(calendarOf(7).part, 'なかば');
  assert.equal(calendarOf(6).part, 'なかば');
  assert.equal(calendarOf(5).part, 'はじめ');
  assert.equal(calendarOf(11).part, 'おわり');
});

test('the month goes 4月→3月 once through a year, and the date is a tenth of the month when seasons are short', () => {
  const MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
  for (const n of LENGTHS) {
    withDays(n, () => {
      const seen = [];
      for (let d = 1; d <= 4 * n; d++) {
        const { month, date, period } = dateOf(d);
        assert.ok(date >= 1 && date <= 31);
        assert.equal(period, date <= 10 ? '上旬' : date <= 20 ? '中旬' : '下旬');
        if (seen[seen.length - 1] !== month) seen.push(month);
      }
      assert.deepEqual(seen, MONTH_ORDER, `n=${n}`);
      // the next year starts again in April
      assert.equal(dateOf(4 * n + 1).month, 4);
      // the real day of the year is continuous and the sun is sensible (day 91 = 1 April)
      for (let d = 1; d <= 4 * n; d++) {
        const real = realDayOfYear(d);
        assert.ok(real >= 1 && real <= 365);
        const sun = sunTimes(d);
        assert.ok(sun.rise > 3 * 3600 && sun.rise < 8 * 3600 && sun.set > 16 * 3600 && sun.set < 21 * 3600, `n=${n} day ${d}`);
      }
      // the days are in the calendar order: the summer days are longer than the winter ones
      const len = (d) => sunTimes(d).set - sunTimes(d).rise;
      assert.ok(len(2 * n) > len(3 * n + Math.ceil(n / 2)), 'summer day > winter day');
      if (n !== 15) {
        const c = calendarOf(1);
        assert.match(c.dateLabel, /^4月(上|中|下)旬$/);
        assert.equal(c.label, `春 1日目（${c.dateLabel}）`);
        assert.equal(dateOf(1).month, 4);
        assert.equal(dateOf(1).period, '上旬');
      }
    });
  }
});

test('the tide table repeats every n days and day 1 is a 中潮 before the 大潮', () => {
  for (const n of LENGTHS) {
    withDays(n, () => {
      assert.equal(TIDE_CYCLES[n].length, n);
      assert.equal(tideOfDay(1)[0], '中潮', `n=${n}: day 1`);
      assert.equal(tideOfDay(n === 15 ? 3 : 2)[0], '大潮', `n=${n}: the 大潮 follows`);
      for (let d = -n; d <= 6 * n; d++) assert.deepEqual(tideOfDay(d), tideOfDay(d + n), `n=${n} day ${d}`);
      const names = new Set();
      for (let d = 1; d <= n; d++) names.add(tideOfDay(d)[0]);
      for (const need of ['大潮', '中潮', '小潮', '若潮']) assert.ok(names.has(need), `n=${n} has ${need}`);
      for (let d = 1; d <= n; d++) {
        const amp = tideOfDay(d)[1];
        assert.ok(amp >= 0.09 && amp <= 0.34);
      }
    });
  }
  assert.deepEqual(TIDE_OFFSETS, { 15: 10, 6: 4, 5: 3 });
});

test('high water slips later by about one cycle of the tide per season: HW_STEP', () => {
  assert.equal(HW_STEP[15], 3000);
  for (const n of [6, 5]) assert.ok(Math.abs(HW_STEP[n] * n - TIDE_PERIOD) <= n, `n=${n}: a season is one lap of the tide`);
  for (const n of LENGTHS) {
    withDays(n, () => {
      for (const d of [1, 2, 10, 33, 100]) {
        const hw = makeDayConditions(77, d).highWater;
        assert.ok(hw >= 0 && hw < TIDE_PERIOD);
      }
      // two days on, high water is HW_STEP later (mod the tide period), within the hour of jitter
      const a = makeDayConditions(77, 20).highWater;
      const b = makeDayConditions(77, 21).highWater;
      const diff = (((b - a) % TIDE_PERIOD) + TIDE_PERIOD) % TIDE_PERIOD;
      const want = HW_STEP[n] % TIDE_PERIOD;
      const err = Math.min(Math.abs(diff - want), TIDE_PERIOD - Math.abs(diff - want));
      assert.ok(err <= 3600, `n=${n}: ${diff} vs ${want}`);
    });
  }
});

test('typhoon days stay in late summer of the year (0.33–0.5 of the year), and they come', () => {
  for (const n of LENGTHS) {
    withDays(n, () => {
      let total = 0;
      for (const seed of [77, 101, 5, 9]) {
        for (let d = 1; d <= 5 * 4 * n; d++) {
          if (!weatherOf(seed, d).typhoon) continue;
          total++;
          const frac = yearDay(d) / (4 * n);
          assert.ok(frac >= 0.33 && frac <= 0.5, `n=${n} seed ${seed} day ${d}: ${frac}`);
          assert.equal(weatherOf(seed, d).rough, true);
        }
      }
      assert.ok(total >= 5, `n=${n}: only ${total} typhoon days`);
      // at most two typhoons a year: 15-day seasons keep the two-day swell (up to 4 days), shorter seasons one day each (up to 2)
      let most = 0;
      for (const seed of [77, 101, 5, 9]) {
        for (let y = 0; y < 5; y++) {
          let c = 0;
          for (let d = y * 4 * n + 1; d <= (y + 1) * 4 * n; d++) if (weatherOf(seed, d).typhoon) c++;
          most = Math.max(most, c);
        }
      }
      assert.ok(most <= (n === 15 ? 4 : 2), `n=${n}: ${most} typhoon days in a year`);
      if (n === 15) assert.ok([77, 101, 5, 9].some((seed) => { for (let d = 1; d < 300; d++) if (weatherOf(seed, d).typhoon && weatherOf(seed, d + 1).typhoon) return true; return false; }), 'two-day swell with 15-day seasons');
    });
  }
});

test('the water warms in spring: 水温の上がる時期 (and 乗っ込み) on at least one spring day, every length', () => {
  for (const n of LENGTHS) {
    withDays(n, () => {
      for (const seed of [77, 101]) {
        let rising = 0;
        let nokkomi = 0;
        for (let d = 1; d <= n; d++) {
          const s = seasonOf(seed, d);
          assert.equal(s.id, 'spring');
          if (s.label === '水温の上がる時期') rising++;
          if (s.nokkomi) nokkomi++;
        }
        assert.ok(rising >= 1, `n=${n} seed ${seed}: no rising day in the first spring`);
        assert.ok(nokkomi >= 1, `n=${n} seed ${seed}: no 乗っ込み day in the first spring`);
      }
      // the autumn is the cooling season
      let falling = 0;
      for (let d = 2 * n + 1; d <= 3 * n; d++) if (seasonOf(77, d).label === '水温の下がる時期') falling++;
      assert.ok(falling >= 1, `n=${n}: no cooling day in the first autumn`);
    });
  }
});

test('the scripted early-season water belongs to 15-day seasons only; the scripted fish stay for every length', () => {
  // 15 days: the script's own water (day 1 = 14.9 ℃)
  assert.equal(makeDayConditions(77, 1).waterTemp, 14.9);
  for (const n of [6, 5]) {
    withDays(n, () => {
      const w = makeDayConditions(77, 1).waterTemp;
      assert.notEqual(w, 14.9, `n=${n}: the curve, not the script`);
      assert.ok(w > 12 && w < 18, `n=${n}: early April water ${w}`);
      // the scripted schools (アジ at 北の瀬東 and 西, day 1) are still there
      const plan = dayPlan(77, 1);
      assert.equal(plan.scripted, true);
      const habitats = plan.schools.filter((s) => s.species === 'aji' && !s.satellite).map((s) => s.habitat);
      assert.ok(habitats.includes('kita_e') && habitats.includes('nishi'), `n=${n}: ${habitats}`);
    });
  }
});

test('a stay (episode) of a school is scaled: アジ stay 3–8 days with 15-day seasons, 1–2 days with 5- and 6-day seasons', () => {
  const runLengths = (seed) => {
    const runs = [];
    for (const hid of ['kita_e', 'nishi', 'minami', 'kita_s']) {
      let run = 0;
      let prev = null;
      for (let d = 20; d < 140; d++) {
        const s = dayPlan(seed, d).schools.find((x) => x.habitat === hid && x.species === 'aji' && !x.satellite);
        const key = s ? s.sigmaH : null; // fixed within one episode of the habitat
        if (key != null && key === prev) run++;
        else {
          if (run) runs.push(run);
          run = key != null ? 1 : 0;
        }
        prev = key;
      }
      if (run) runs.push(run);
    }
    return runs;
  };
  const long = Math.max(...runLengths(77));
  assert.ok(long >= 3 && long <= 8, `15 days: longest stay ${long}`);
  for (const n of [6, 5]) {
    withDays(n, () => {
      for (const seed of [77, 101]) {
        const runs = runLengths(seed);
        assert.ok(runs.length > 5);
        assert.ok(Math.max(...runs) <= 3, `n=${n} seed ${seed}: longest stay ${Math.max(...runs)}`);
        assert.ok(Math.max(...runs) < long);
      }
    });
  }
});

test('the almanac and the season card work with every length', () => {
  for (const n of LENGTHS) {
    withDays(n, () => {
      for (const d of [1, n, 2 * n + 1, 3 * n, 4 * n, 4 * n + 1]) {
        const a = almanacOf(77, d);
        assert.equal(a.calendar.dayOfSeason, ((d - 1) % n) + 1);
        assert.ok(a.turnNote.length > 10);
        assert.ok(Array.isArray(a.inSeason) && Array.isArray(a.arriving) && Array.isArray(a.leaving));
      }
    });
  }
});

test('the day plan and conditions are pure functions of (seed, day, season length), and caches follow the length', () => {
  const sig = (seed, d) => JSON.stringify([dayPlan(seed, d), makeDayConditions(seed, d)]);
  const base = [sig(77, 40), sig(101, 99)];
  const trial15 = JSON.stringify(trialPlan(77).schools.map((s) => [s.id, s.counts]));
  for (const n of [6, 5]) {
    withDays(n, () => {
      assert.equal(sig(77, 40), sig(77, 40));
      assert.notEqual(sig(77, 40), base[0], `n=${n}: a different calendar makes a different day 40`);
      const t = JSON.stringify(trialPlan(77).schools.map((s) => [s.id, s.counts]));
      assert.notEqual(t, trial15, `n=${n}: the 1日試遊 is built from the schools of this calendar`);
    });
  }
  assert.deepEqual([sig(77, 40), sig(101, 99)], base, 'back to 15: the same as before');
  assert.equal(JSON.stringify(trialPlan(77).schools.map((s) => [s.id, s.counts])), trial15);
});
