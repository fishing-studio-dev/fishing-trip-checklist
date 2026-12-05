// 暦（本作設定）: four seasons a year; the length of a season is chosen when a
// new game starts — 15 days (the original: a year of 60 days), or 6 or 5 days
// (a year of 24 or 20), set with configureCalendar(). Seasons follow the sea,
// which runs about a month behind the land (R14): 春 = April–June (the water
// warms), 夏 = July–September (warm), 秋 = October–December (it cools), 冬 =
// January–March (cold). With 15 days one game day stands for about six days
// of the real calendar (five game days to a month); with fewer days to a
// season each game day stands for more (the date is then only a tenth of the
// month: 上旬・中旬・下旬). Day 1 of a save is 春の1日目 (April). Everything
// here is a pure function of the day number and the configured season length.
//
// SEASON_DAYS and YEAR_DAYS are live bindings: importers see the new value after
// configureCalendar(). Never copy them into a module-level constant — compute
// from them when needed.

export let YEAR_DAYS = 60;
export let SEASON_DAYS = 15;

/** Set the length of a season (15, 6 or 5 game days; anything else is 15). */
export function configureCalendar(seasonDays) {
  const n = seasonDays === 6 || seasonDays === 5 ? seasonDays : 15;
  SEASON_DAYS = n;
  YEAR_DAYS = 4 * n;
}

/** The configured length of a season in game days. */
export function calendarDays() {
  return SEASON_DAYS;
}

/** A number of days written for the 15-day season, in the current season's length (at least 1). */
export function scaleDays(n15) {
  return Math.max(1, Math.round((n15 * SEASON_DAYS) / 15));
}
export const SEASONS = [
  { id: 'spring', name: '春', months: '4〜6月', water: '水温の上がる時期' },
  { id: 'summer', name: '夏', months: '7〜9月', water: '水温の高い時期' },
  { id: 'autumn', name: '秋', months: '10〜12月', water: '水温の下がる時期' },
  { id: 'winter', name: '冬', months: '1〜3月', water: '水温の低い時期' },
];
const MONTHS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];

/** Day within the year, 0..YEAR_DAYS-1 (day 1 → 0). */
export function yearDay(day) {
  return ((((day - 1) % YEAR_DAYS) + YEAR_DAYS) % YEAR_DAYS);
}

/** Which game year (1, 2, …) the day falls in. */
export function yearOf(day) {
  return Math.floor((Math.max(1, day) - 1) / YEAR_DAYS) + 1;
}

const MONTH_LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Day of the real year (1..365) the middle of the year-day stands for, for a season of fewer than 15 days. */
function realDayShort(yd) {
  const span = 365 / YEAR_DAYS;
  return ((91 + Math.floor(yd * span + span / 2) - 1) % 365) + 1; // 1 April = day 91
}

/**
 * The date the day stands for: month 1..12 and day of month (1, 7, 13, 19, 25 with
 * 15-day seasons). `period` is 上旬 / 中旬 / 下旬.
 */
export function dateOf(day) {
  const yd = yearDay(day);
  if (SEASON_DAYS === 15) {
    const date = 1 + (yd % 5) * 6;
    return { month: MONTHS[Math.floor(yd / 5)], date, period: date <= 10 ? '上旬' : date <= 20 ? '中旬' : '下旬' };
  }
  let rest = realDayShort(yd);
  let m = 0;
  while (m < 11 && rest > MONTH_LENGTHS[m]) rest -= MONTH_LENGTHS[m++];
  return { month: m + 1, date: rest, period: rest <= 10 ? '上旬' : rest <= 20 ? '中旬' : '下旬' };
}

/**
 * Position in the year as a fraction 0..1 at game time t of the day (0 =
 * 1 April, 0.5 = 1 October). Continuous across days, for smooth seasonal curves.
 */
export function yearPos(day, t = 12 * 3600) {
  return (yearDay(day) + t / 86400) / YEAR_DAYS;
}

/** Everything the screens say about the date. */
export function calendarOf(day) {
  const yd = yearDay(day);
  const si = Math.floor(yd / SEASON_DAYS);
  const season = SEASONS[si];
  const { month, date, period } = dateOf(day);
  const dayOfSeason = (yd % SEASON_DAYS) + 1;
  const part = ['はじめ', 'なかば', 'おわり'][Math.min(2, Math.floor(((dayOfSeason - 1) * 3) / SEASON_DAYS))];
  const where = SEASON_DAYS === 15 ? `${month}月${date}日ごろ` : `${month}月${period}`;
  return {
    year: yearOf(day),
    yearDay: yd,
    seasonIndex: si,
    season: season.id,
    seasonName: season.name,
    dayOfSeason,
    part, // はじめ / なかば / おわり of the season
    month,
    date,
    period,
    dateLabel: where,
    label: `${season.name} ${dayOfSeason}日目（${where}）`,
    firstOfSeason: dayOfSeason === 1,
    lastOfYear: yd === YEAR_DAYS - 1,
  };
}

/** Day of the real year (1..365) the game day stands for — used for the sun. */
export function realDayOfYear(day) {
  // 1 April = day 91 of the year; with 15-day seasons each game day covers six real days (its middle is +3)
  if (SEASON_DAYS !== 15) return realDayShort(yearDay(day));
  return ((91 + yearDay(day) * 6 + 3 - 1) % 365) + 1;
}

// The sun over the fictional port (本作設定: about the latitude of northern
// Kyushu, clock time JST). A standard approximation — good to a few minutes.
const LAT = (33.6 * Math.PI) / 180;
const LON = 130.4;

/** Sunrise and sunset (game seconds since midnight) for the day. */
export function sunTimes(day) {
  const n = realDayOfYear(day);
  const g = (2 * Math.PI * (n - 1)) / 365;
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eot = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)); // minutes
  const zen = (90.833 * Math.PI) / 180;
  const cosH = (Math.cos(zen) - Math.sin(LAT) * Math.sin(decl)) / (Math.cos(LAT) * Math.cos(decl));
  const H = (Math.acos(Math.max(-1, Math.min(1, cosH))) * 180) / Math.PI; // degrees
  const noon = 720 - 4 * (LON - 135) - eot; // minutes, JST
  const rise = (noon - 4 * H) * 60;
  const set = (noon + 4 * H) * 60;
  return { rise: Math.round(rise), set: Math.round(set) };
}

const roundTo = (t, step) => Math.round(t / step) * step;
const DAY_TRIP_END_LATEST = 14 * 3600; // the day trip's automatic return, at the latest (warning an hour before)

/**
 * The working hours of the day (R18): out an hour before sunrise, home by
 * 14:00 (or half an hour before sunset when that is earlier) — the return
 * warning an hour before the automatic return. The evening trip (イカ釣り) leaves an hour
 * before sunset and fishes into the night, home by 23:30 at the latest.
 */
export function dayTimes(day) {
  const sun = sunTimes(day);
  const depart = roundTo(sun.rise - 3600, 600);
  const end = Math.min(DAY_TRIP_END_LATEST, roundTo(sun.set - 1800, 600)); // (ユーザー 2026-12-04: home by 14:00 at the latest; the afternoon dragged)
  // イカ釣り（第3期）: out just before sunset, the lamps lit at dusk, fishing on into
  // the night — home by about eight hours after sunset, 03:00 at the latest
  // (times past midnight run on from 24:00: 25:30 is 01:30 the next morning)
  const nightDepart = roundTo(sun.set - 1200, 600);
  const nightEnd = Math.min(27 * 3600, roundTo(sun.set + 8 * 3600, 600));
  return {
    sunrise: sun.rise,
    sunset: sun.set,
    depart,
    warn: end - 3600,
    end,
    night: { depart: nightDepart, warn: nightEnd - 3600, end: nightEnd },
  };
}

/** How light it is at time t (0 = night, 1 = full day): twilight lasts about 40 minutes. */
export function daylightAt(sun, t) {
  const tw = 2400;
  const up = Math.max(0, Math.min(1, (t - (sun.rise - tw * 0.5)) / tw));
  const down = Math.max(0, Math.min(1, ((sun.set + tw * 0.5) - t) / tw));
  return Math.min(up, down);
}

/**
 * Low-light feeding windows (まずめ) around sunrise and sunset: 1 at the
 * centre, falling off over about an hour and a half. Returns {dawn, dusk}.
 */
export function twilightAt(sun, t, width = 1.4 * 3600) {
  const dawn = Math.exp(-(((t - (sun.rise + 900)) / width) ** 2));
  const dusk = Math.exp(-(((t - (sun.set - 900)) / width) ** 2));
  return { dawn, dusk };
}
