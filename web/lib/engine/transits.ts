// 行運（規格書第五節「未來 12 個月」）：換星座、停滯、行運行星與本命點的精確相位、日月食、月小限。
// 演算法與 calc/hermes_calc/transits.py 相同：逐日取樣找變號，再以二分法求到約 1 分鐘。

import { type Chart, signOf, wholeSignHouse } from "./chart";
import type { Series } from "./series";
import { DOMICILE, mod, round } from "./tables";
import { isoLocal, jdFromMs, parseLocal, resolveTimezone, zoneOffsetSeconds, type ResolvedZone } from "./time";

export const TRANSIT_INGRESS = ["mars", "jupiter", "saturn"];
export const TRANSIT_STATIONS = ["mercury", "venus", "mars", "jupiter", "saturn"];
// 行運行星 → 要找的相位角（Hellenistic 以土木為主，火星只取合與對沖）
export const TRANSIT_ASPECTS: Record<string, number[]> = {
  saturn: [0, 60, 90, 120, 180],
  jupiter: [0, 60, 90, 120, 180],
  mars: [0, 180],
};
export const TRANSIT_TARGETS = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "ascendant", "midheaven", "fortune", "spirit"];
const ASPECT_NAME: Record<number, string> = { 0: "conjunction", 60: "sextile", 90: "square", 120: "trine", 180: "opposition" };

export type TransitEvent = {
  type: "ingress" | "station" | "aspect" | "eclipse";
  utc: string;
  date: string; // 當地日期
  planet: string; // 日月食時為 sun（日食）或 moon（月食）
  longitude: number;
  sign: number;
  house: number;
  retrograde?: boolean;
  direction?: "retrograde" | "direct";
  aspect?: string;
  target?: string;
  kind?: "solar" | "lunar";
  near?: string[]; // 日月食 5° 內的本命點
};

export type MonthProfection = { start: string; end: string; sign: number; house: number; lord: string; lord_house: number };

const signedDelta = (a: number, b: number) => mod(a - b + 180, 360) - 180;
const DAY_MS = 86400000;
const msFromJd = (jd: number) => (jd - 2440587.5) * DAY_MS;

function localDate(zone: ResolvedZone, jd: number) {
  const ms = msFromJd(jd);
  const off = zone.kind === "fixed" ? zone.offset : zoneOffsetSeconds(zone.name, ms);
  return isoLocal(ms + off * 1000).slice(0, 10);
}

function bisect(f: (jd: number) => number, a: number, b: number) {
  let fa = f(a);
  for (let i = 0; i < 40 && b - a > 1 / 1440; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if ((fa < 0) === (fm < 0)) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

/** 逐日取樣，回傳 f 變號（且非 ±180° 折返造成）的時刻 */
function roots(f: (jd: number) => number, jd0: number, jd1: number) {
  const out: number[] = [];
  let prev = f(jd0);
  for (let jd = jd0 + 1; jd <= jd1 + 1e-9; jd += 1) {
    const cur = f(jd);
    if ((prev < 0) !== (cur < 0) && Math.abs(cur - prev) < 90) out.push(bisect(f, jd - 1, jd));
    prev = cur;
  }
  return out;
}

export function natalTargets(chart: Chart): Record<string, number> {
  const t: Record<string, number> = {};
  for (const k of TRANSIT_TARGETS) {
    if (k === "ascendant") t[k] = chart.ascendant.longitude;
    else if (k === "midheaven") t[k] = chart.midheaven.longitude;
    else if (k === "fortune" || k === "spirit") t[k] = chart.lots[k].longitude;
    else t[k] = chart.points[k].longitude;
  }
  return t;
}

export function transits(series: Series, chart: Chart, from: string, days = 365) {
  const zone = resolveTimezone(chart.timezone, chart.longitude);
  const tzName = zone.kind === "iana" ? zone.name : chart.timezone;
  // 起點：當地 from 日 00:00
  const startLocal = parseLocal(`${from}T00:00`);
  const startOff = zone.kind === "fixed" ? zone.offset : zoneOffsetSeconds(zone.name, startLocal);
  const jd0 = jdFromMs(startLocal - startOff * 1000);
  const jd1 = jd0 + days;
  if (!series.inRange(jd0 - 1) || !series.inRange(jd1 + 1)) throw new Error("行運期間超出目前星曆檔的範圍（1850–2149）");

  const ascSign = chart.ascendant.sign;
  const lon = (b: string, jd: number) => mod(series.value(`${b}.lon`, jd), 360);
  const speed = (b: string, jd: number) => signedDelta(series.value(`${b}.lon`, jd + 0.5), series.value(`${b}.lon`, jd - 0.5));
  const event = (type: TransitEvent["type"], planet: string, jd: number, extra: Partial<TransitEvent> = {}): TransitEvent => {
    const l = lon(planet, jd);
    return {
      type, utc: isoLocal(Math.round(msFromJd(jd) / 60000) * 60000) + "Z", date: localDate(zone, jd), planet,
      longitude: round(l, 4), sign: signOf(l), house: wholeSignHouse(l, ascSign), ...extra,
    };
  };

  const events: TransitEvent[] = [];

  // 換星座：以「距離下一個星座起點」的帶號角度找變號
  for (const p of TRANSIT_INGRESS) {
    for (let s = 0; s < 12; s++) {
      for (const jd of roots((t) => signedDelta(lon(p, t), s * 30), jd0, jd1)) {
        // 時刻取精確交界，星座取交界之後（順行進入 s，或逆行退回 s−1）
        const after = lon(p, jd + 0.01);
        events.push(event("ingress", p, jd, { sign: signOf(after), house: wholeSignHouse(after, ascSign), retrograde: speed(p, jd) < 0 }));
      }
    }
  }

  // 停滯
  for (const p of TRANSIT_STATIONS) {
    for (const jd of roots((t) => speed(p, t), jd0, jd1)) {
      events.push(event("station", p, jd, { direction: speed(p, jd + 1) < 0 ? "retrograde" : "direct" }));
    }
  }

  // 精確相位
  const natal = natalTargets(chart);
  for (const [p, angles] of Object.entries(TRANSIT_ASPECTS)) {
    for (const [target, nl] of Object.entries(natal)) {
      for (const a of angles) {
        const offsets = a === 0 || a === 180 ? [a] : [a, -a];
        for (const off of offsets) {
          for (const jd of roots((t) => signedDelta(lon(p, t), nl + off), jd0, jd1)) {
            events.push(event("aspect", p, jd, { aspect: ASPECT_NAME[a], target, retrograde: speed(p, jd) < 0 }));
          }
        }
      }
    }
  }

  // 日月食：朔望時月亮黃緯小於食限。月亮視差由角速度估計（r²ω 守恆 → 視差 ∝ √ω）。
  for (const [phase, kind] of [[0, "solar"], [180, "lunar"]] as const) {
    for (const jd of roots((t) => signedDelta(lon("moon", t) - lon("sun", t), phase), jd0, jd1)) {
      const beta = Math.abs(series.value("moon.lat", jd)) * 0.9962;
      const parallax = 0.9507 * Math.sqrt(Math.abs(speed("moon", jd)) / 13.1764);
      const moonRadius = 0.2725 * parallax;
      const sunRadius = 0.2666;
      const limit = kind === "solar"
        ? parallax - 0.0024 + moonRadius + sunRadius // 偏食
        : 1.02 * (parallax + sunRadius + 0.0024) + moonRadius; // 半影月食
      if (beta > limit) continue;
      const body = kind === "solar" ? "sun" : "moon";
      const l = lon(body, jd);
      const near = Object.entries(natal).filter(([, nl]) => Math.abs(signedDelta(l, nl)) <= 5).map(([k]) => k);
      events.push(event("eclipse", body, jd, { kind, near }));
    }
  }

  events.sort((a, b) => a.utc.localeCompare(b.utc));

  // 開始時的位置
  const positions = ["sun", "mercury", "venus", "mars", "jupiter", "saturn"].map((p) => {
    const l = lon(p, jd0);
    return { planet: p, longitude: round(l, 4), sign: signOf(l), house: wholeSignHouse(l, ascSign), degree: round(mod(l, 30), 4), retrograde: speed(p, jd0) < 0 };
  });

  return {
    from, to: localDate(zone, jd1), timezone: tzName, positions, events,
    months: monthlyProfections(chart, from, localDate(zone, jd1)),
  };
}

/** 月小限：每年從生日起，每個月（以生日的日期為界）往下一個星座，起點是當年小限星座。 */
export function monthlyProfections(chart: Chart, from: string, to: string): MonthProfection[] {
  const birth = chart.birth_local.slice(0, 10);
  const [by, bm, bd] = birth.split("-").map(Number);
  const monthStart = (m: number) => {
    // 第 m 個月（出生起算）的起始日；日期不存在時（例如 31 日）取該月最後一天
    const y = by + Math.floor((bm - 1 + m) / 12);
    const mo = ((bm - 1 + m) % 12) + 1;
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(Math.min(bd, last)).padStart(2, "0")}`;
  };
  const [fy, fm] = from.split("-").map(Number);
  let m = Math.max(0, (fy - by) * 12 + (fm - bm) - 1);
  while (m > 0 && monthStart(m) > from) m--;
  const out: MonthProfection[] = [];
  for (; monthStart(m) <= to; m++) {
    const start = monthStart(m);
    const end = monthStart(m + 1);
    if (end <= from) continue;
    const age = Math.floor(m / 12);
    const sign = mod(chart.ascendant.sign + age + (m % 12), 12);
    const lord = DOMICILE[sign];
    out.push({ start, end, sign, house: mod(sign - chart.ascendant.sign, 12) + 1, lord, lord_house: chart.points[lord].house });
  }
  return out;
}
