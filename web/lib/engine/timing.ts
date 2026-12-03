// 年度小限法與黃道釋放（回歸年）。時間以「當地時間的 UTC 欄位毫秒」運算，同 Python 的 naive datetime。
import type { Chart } from "./chart";
import { DOMICILE, mod } from "./tables";
import { isoDate, parseLocal } from "./time";

const TROPICAL_YEAR_DAYS = 365.2422;
const MINOR_YEARS = [15, 8, 20, 25, 19, 20, 8, 15, 12, 27, 30, 12];

/** timedelta(days=x)：四捨五入到微秒 */
const days = (x: number) => Math.round(x * 86400e6) / 1000;

function ymd(s: string) {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}

export function ageOn(chart: Chart, on: string) {
  const b = ymd(chart.birth_local.slice(0, 10));
  const o = ymd(on);
  let years = o.y - b.y;
  if (o.m < b.m || (o.m === b.m && o.d < b.d)) years -= 1;
  return years;
}

export function profection(chart: Chart, on: string) {
  const age = ageOn(chart, on);
  const sign = mod(chart.ascendant.sign + age, 12);
  const lord = DOMICILE[sign];
  return {
    age,
    house: mod(age, 12) + 1,
    sign,
    lord_of_year: lord,
    lord_house: chart.points[lord].house,
    lord_total_score: chart.dignities?.[lord]?.total_score ?? null,
    planets_in_sign: Object.entries(chart.points).filter(([, p]) => p.sign === sign).map(([n]) => n),
  };
}

function fortunePosition(sign: number, fortuneSign: number) {
  const place = mod(sign - fortuneSign, 12) + 1;
  return place === 10 ? "peak_strongest" : [1, 4, 7].includes(place) ? "peak" : null;
}

type P = {
  level: number; sign: number; start: string; end: string; loosing_of_bond: boolean;
  fortune_angle: string | null; _start: number; _end: number; sub?: P[];
};

function periods(startSign: number, start: number, end: number, unitDays: number, fortuneSign: number, level: number): P[] {
  const out: P[] = [];
  let sign = startSign;
  let cursor = start;
  let steps = 0;
  while (cursor < end) {
    const loosing = steps === 12 && level > 1;
    if (loosing) sign = (startSign + 6) % 12;
    const length = days(MINOR_YEARS[sign] * unitDays);
    const periodEnd = level > 1 ? Math.min(cursor + length, end) : cursor + length;
    out.push({
      level, sign, start: isoDate(cursor), end: isoDate(periodEnd), loosing_of_bond: loosing,
      fortune_angle: fortunePosition(sign, fortuneSign), _start: cursor, _end: periodEnd,
    });
    cursor = periodEnd;
    sign = (sign + 1) % 12;
    steps += 1;
  }
  return out;
}

function clean(p: P, keepSub = false): any {
  const { _start, _end, sub, ...rest } = p;
  return keepSub && sub ? { ...rest, sub: sub.map((s) => clean(s)) } : rest;
}

export function zodiacalReleasing(chart: Chart, lot: "fortune" | "spirit" = "spirit", untilAge = 90, on: string | null = null) {
  const birth = parseLocal(chart.birth_local);
  const end = birth + days(untilAge * TROPICAL_YEAR_DAYS);
  const fortuneSign = chart.lots.fortune.sign;
  const startSign = chart.lots[lot].sign;
  const level1 = periods(startSign, birth, end, TROPICAL_YEAR_DAYS, fortuneSign, 1);
  for (const p1 of level1) p1.sub = periods(p1.sign, p1._start, p1._end, TROPICAL_YEAR_DAYS / 12, fortuneSign, 2);
  let current = null;
  if (on) {
    const moment = parseLocal(`${on}T12:00`);
    for (const p1 of level1) {
      if (p1._start <= moment && moment < p1._end) {
        for (const p2 of p1.sub!) {
          if (p2._start <= moment && moment < p2._end) {
            const level3 = periods(p2.sign, p2._start, p2._end, TROPICAL_YEAR_DAYS / 144, fortuneSign, 3);
            const p3 = level3.find((p) => p._start <= moment && moment < p._end)!;
            current = { level1: clean(p1), level2: clean(p2), level3: clean(p3) };
          }
        }
      }
    }
  }
  return { lot, periods: level1.map((p) => clean(p, true)), current };
}

