// 星盤計算（移植自 calc/hermes_calc，結果與 Python 版逐項比對過，見 web/scripts/compare-engine.mjs）。

import { assessChart } from "./dignity";
import { computeLots } from "./lots";
import { computeRelations } from "./relations";
import type { Series } from "./series";
import { mod, round } from "./tables";
import { isoLocal, jdFromMs, localToUtc, parseLocal, resolveTimezone } from "./time";

export const BODIES = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
const ASC_BOUNDARY_DEG = 2.0;
const SECT_BOUNDARY_DEG = 1.0;
const RAD = Math.PI / 180;

export type Point = {
  name: string;
  longitude: number;
  sign: number;
  degree: number;
  house: number;
  speed: number | null;
  latitude: number | null;
};

export type Chart = {
  birth_local: string;
  timezone: string;
  birth_utc: string;
  latitude: number;
  longitude: number;
  ascendant: Point;
  midheaven: Point;
  points: Record<string, Point>;
  is_day: boolean;
  sun_altitude: number;
  warnings: string[];
  dignities: Record<string, any>;
  lots: Record<string, any>;
  relations: any;
};

export const signOf = (lon: number) => Math.floor(lon / 30) % 12;
export const wholeSignHouse = (lon: number, ascSign: number) => mod(signOf(lon) - ascSign, 12) + 1;

export function makePoint(name: string, longitude: number, ascSign: number, speed: number | null = null, latitude: number | null = null): Point {
  longitude = mod(longitude, 360);
  return {
    name,
    longitude: round(longitude, 6),
    sign: signOf(longitude),
    degree: round(mod(longitude, 30), 6),
    house: wholeSignHouse(longitude, ascSign),
    speed: speed == null ? null : round(speed, 6),
    latitude: latitude == null ? null : round(latitude, 6),
  };
}

function eraDeg(jd: number) {
  const d = jd - 2451545.0;
  return mod(360 * (0.779057273264 + 0.00273781191135448 * d + mod(d, 1)), 360);
}

function signedDelta(a: number, b: number) {
  return mod(a - b + 180, 360) - 180;
}

export function computeChart(series: Series, birthLocal: string, tz: string, latitude: number, longitude: number): Chart {
  const localMs = parseLocal(birthLocal);
  const utcMs = localToUtc(localMs, resolveTimezone(tz, longitude));
  const jd = jdFromMs(utcMs); // 民用時間以 UT1 解讀
  if (!series.inRange(jd - 0.5) || !series.inRange(jd + 0.5)) {
    throw new Error("出生日期超出目前星曆檔的範圍：1850-01-02 至 2149-12-26");
  }
  const gast = mod(eraDeg(jd) + series.value("gast_minus_era", jd), 360);
  const eps = series.value("obliquity", jd) * RAD;
  const ramc = mod(gast + longitude, 360) * RAD;
  const phi = latitude * RAD;
  const ascLon = mod(Math.atan2(Math.cos(ramc), -(Math.sin(eps) * Math.tan(phi) + Math.cos(eps) * Math.sin(ramc))) / RAD, 360);
  const mcLon = mod(Math.atan2(Math.sin(ramc), Math.cos(ramc) * Math.cos(eps)) / RAD, 360);
  const ascSign = signOf(ascLon);

  const points: Record<string, Point> = {};
  for (const b of BODIES) {
    const lon = mod(series.value(`${b}.lon`, jd), 360);
    const lat = series.value(`${b}.lat`, jd);
    const speed = signedDelta(series.value(`${b}.lon`, jd + 0.5), series.value(`${b}.lon`, jd - 0.5));
    points[b] = makePoint(b, lon, ascSign, speed, lat);
  }
  const tt = jd + series.value("delta_t", jd) / 86400;
  const T = (tt - 2451545.0) / 36525;
  const node = 125.0445479 - 1934.1362891 * T + 0.0020754 * T ** 2 + T ** 3 / 467441.0 - T ** 4 / 60616000.0;
  points.node = makePoint("node", mod(node, 360), ascSign);

  // 太陽高度角：視黃經緯 → 赤經赤緯 → 地平高度（不含大氣折射）
  const sl = mod(series.value("sun.lon", jd), 360) * RAD;
  const sb = series.value("sun.lat", jd) * RAD;
  const ra = Math.atan2(Math.sin(sl) * Math.cos(eps) - Math.tan(sb) * Math.sin(eps), Math.cos(sl));
  const dec = Math.asin(Math.sin(sb) * Math.cos(eps) + Math.cos(sb) * Math.sin(eps) * Math.sin(sl));
  const ha = ramc - ra;
  const sunAlt = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(ha)) / RAD;
  const isDay = sunAlt > 0;

  const warnings: string[] = [];
  const ascWithin = mod(ascLon, 30);
  if (ascWithin < ASC_BOUNDARY_DEG || ascWithin > 30 - ASC_BOUNDARY_DEG) {
    warnings.push("上升點接近星座交界，出生時間些微誤差就可能換上升星座，建議校正出生時間");
  }
  if (Math.abs(sunAlt) < SECT_BOUNDARY_DEG) warnings.push("太陽貼近地平線，日夜盤判定可能因出生時間誤差而改變");

  const chart: Chart = {
    birth_local: isoLocal(localMs),
    timezone: tz,
    birth_utc: isoLocal(Math.floor(utcMs / 1000) * 1000) + "Z",
    latitude,
    longitude,
    ascendant: makePoint("ascendant", ascLon, ascSign),
    midheaven: makePoint("midheaven", mcLon, ascSign),
    points,
    is_day: isDay,
    sun_altitude: round(sunAlt, 4),
    warnings,
    dignities: {},
    lots: {},
    relations: {},
  };
  chart.relations = computeRelations(chart);
  chart.dignities = assessChart(chart);
  chart.lots = computeLots(chart);
  return chart;
}
