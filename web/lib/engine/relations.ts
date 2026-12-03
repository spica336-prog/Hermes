import type { Chart, Point } from "./chart";
import { CLASSICAL, DOMICILE, EXALTATION, mod, round } from "./tables";

export const PLANETS = [...CLASSICAL, "uranus", "neptune", "pluto"];
const MALEFICS = ["mars", "saturn"];
const SIGN_ASPECTS: Record<number, [string, number]> = {
  0: ["conjunction", 0], 2: ["sextile", 60], 3: ["square", 90], 4: ["trine", 120], 6: ["opposition", 180],
};
const TIGHT_ORB = 3.0;
const ENCLOSURE_ORB = 7.0;
const RAY_ANGLES = [0, 60, -60, 90, -90, 120, -120, 180];

export function signDistance(a: number, b: number) {
  const d = mod(b - a, 12);
  return Math.min(d, 12 - d);
}

function separation(a: number, b: number) {
  const d = mod(Math.abs(a - b), 360);
  return d > 180 ? 360 - d : d;
}

export function aspectBetween(a: Point, b: Point): Record<string, any> {
  const dist = signDistance(a.sign, b.sign);
  if (!(dist in SIGN_ASPECTS)) return { aspect: "aversion", witnessing: false };
  const [name, exact] = SIGN_ASPECTS[dist];
  const orb = Math.abs(separation(a.longitude, b.longitude) - exact);
  let applying: boolean | null = null;
  if (a.speed != null && b.speed != null) {
    const step = 0.01;
    const later = Math.abs(separation(a.longitude + a.speed * step, b.longitude + b.speed * step) - exact);
    applying = later < orb;
  }
  return { aspect: name, witnessing: true, orb: round(orb, 4), tight: orb <= TIGHT_ORB, applying };
}

export function receives(chart: Chart, host: string, guest: string): string | null {
  const g = chart.points[guest];
  const h = chart.points[host];
  if (!(signDistance(g.sign, h.sign) in SIGN_ASPECTS)) return null;
  if (DOMICILE[g.sign] === host) return "domicile";
  if (EXALTATION[host]?.[0] === g.sign) return "exaltation";
  return null;
}

export function overcomes(chart: Chart, a: string, b: string): string | null {
  const d = mod(chart.points[a].sign - chart.points[b].sign, 12);
  return d === 9 ? "superior_square" : d === 10 ? "superior_sextile" : null;
}

export function enclosure(chart: Chart, planet: string) {
  const target = chart.points[planet].longitude;
  const contacts: [number, string, number][] = [];
  for (const other of CLASSICAL) {
    if (other === planet) continue;
    const lon = chart.points[other].longitude;
    for (const angle of RAY_ANGLES) {
      const d = mod(lon + angle - target + 180, 360) - 180;
      if (d !== 0) contacts.push([d, other, angle]);
    }
  }
  let before: [number, string, number] | null = null;
  let after: [number, string, number] | null = null;
  for (const c of contacts) {
    if (c[0] < 0 && (!before || c[0] > before[0])) before = c;
    if (c[0] > 0 && (!after || c[0] < after[0])) after = c;
  }
  if (!before || !after) return null;
  if (MALEFICS.includes(before[1]) && MALEFICS.includes(after[1]) && before[1] !== after[1]) {
    if (Math.abs(before[0]) <= ENCLOSURE_ORB && after[0] <= ENCLOSURE_ORB) {
      return {
        before: { planet: before[1], ray: before[2], distance: round(-before[0], 4) },
        after: { planet: after[1], ray: after[2], distance: round(after[0], 4) },
      };
    }
  }
  return null;
}

export function computeRelations(chart: Chart) {
  const pairs: Record<string, any> = {};
  for (let i = 0; i < PLANETS.length; i++) {
    for (let j = i + 1; j < PLANETS.length; j++) {
      const a = PLANETS[i];
      const b = PLANETS[j];
      const info = aspectBetween(chart.points[a], chart.points[b]);
      if (CLASSICAL.includes(a) && CLASSICAL.includes(b)) {
        info.reception = { [`${a}_receives_${b}`]: receives(chart, a, b), [`${b}_receives_${a}`]: receives(chart, b, a) };
        info.overcoming = { [`${a}_over_${b}`]: overcomes(chart, a, b), [`${b}_over_${a}`]: overcomes(chart, b, a) };
      }
      pairs[`${a}-${b}`] = info;
    }
  }
  const planets: Record<string, any> = {};
  for (const p of CLASSICAL) {
    const lord = DOMICILE[chart.points[p].sign];
    planets[p] = {
      received_by_domicile_lord: lord !== p && receives(chart, lord, p) === "domicile",
      overcome_by: CLASSICAL.filter((m) => m !== p && overcomes(chart, m, p)),
      enclosure: enclosure(chart, p),
    };
  }
  return { pairs, planets };
}
