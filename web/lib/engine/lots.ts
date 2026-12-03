import { type Chart, makePoint } from "./chart";
import { angularDistance } from "./dignity";
import { DOMICILE, mod, round } from "./tables";

const LOT_FORMULAS: [string, string, string][] = [
  ["fortune", "sun", "moon"], ["spirit", "moon", "sun"], ["eros", "spirit", "venus"], ["necessity", "mercury", "fortune"],
  ["courage", "mars", "fortune"], ["victory", "spirit", "jupiter"], ["nemesis", "saturn", "fortune"],
];
const REVERSED_AT_NIGHT = new Set(["fortune", "spirit"]);
const ASPECT_SIGN_DISTANCES: Record<number, string> = { 0: "conjunction", 2: "sextile", 3: "square", 4: "trine", 6: "opposition" };

export function signRelation(a: number, b: number) {
  const d0 = mod(b - a, 12);
  const d = Math.min(d0, 12 - d0);
  return ASPECT_SIGN_DISTANCES[d] ?? "aversion";
}

export function computeLots(chart: Chart) {
  const asc = chart.ascendant.longitude;
  const ascSign = chart.ascendant.sign;
  const lon: Record<string, number> = Object.fromEntries(Object.entries(chart.points).map(([k, p]) => [k, p.longitude]));
  const result: Record<string, any> = {};
  for (let [name, a, b] of LOT_FORMULAS) {
    if (!chart.is_day && REVERSED_AT_NIGHT.has(name)) [a, b] = [b, a];
    const l = mod(asc + lon[b] - lon[a], 360);
    lon[name] = l;
    const point = makePoint(name, l, ascSign);
    const ruler = DOMICILE[point.sign];
    const rp = chart.points[ruler];
    const rel = signRelation(rp.sign, point.sign);
    result[name] = {
      longitude: point.longitude, sign: point.sign, degree: point.degree, house: point.house,
      formula: `ASC + ${b} − ${a}`, ruler, ruler_house: rp.house, ruler_relation: rel,
      ruler_witnesses: rel !== "aversion", ruler_total_score: chart.dignities?.[ruler]?.total_score ?? null,
    };
  }
  result.fortune_spirit_relation = signRelation(result.fortune.sign, result.spirit.sign);
  result.fortune_spirit_distance = round(angularDistance(result.fortune.longitude, result.spirit.longitude), 4);
  return result;
}
