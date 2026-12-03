import type { Chart } from "./chart";
import { CLASSICAL, DOMICILE, EXALTATION, TRIPLICITY, faceRuler, mod, termRuler } from "./tables";

const SCORES: Record<string, number> = {
  domicile: 5, exaltation: 4, triplicity: 3, term: 2, face: 1, detriment: -5, fall: -4, peregrine: -5,
  direct: 4, retrograde: -5, fast: 2, slow: -2, under_beams: -4, in_sect: 2, malefic_contrary_to_sect: -2,
  received: 2, afflicted_by_contrary_malefic: -3,
};
const HOUSE_SCORES: Record<number, number> = { 1: 5, 10: 5, 4: 4, 7: 4, 11: 4, 2: 3, 5: 3, 9: 2, 3: 1, 6: -2, 8: -2, 12: -5 };
const UNDER_BEAMS_DEG = 15.0;
const MEAN_SPEED: Record<string, number> = {
  sun: 0.9856, moon: 13.1764, mercury: 0.9856, venus: 0.9856, mars: 0.524, jupiter: 0.0831, saturn: 0.0335,
};

export function angularDistance(a: number, b: number) {
  const d = mod(Math.abs(a - b), 360);
  return d > 180 ? 360 - d : d;
}

function mercuryIsDiurnal(sun: number, mercury: number) {
  const d = mod(sun - mercury, 360);
  return d > 0 && d < 180;
}

function sectMembers(isDay: boolean, sun: number, mercury: number) {
  const m = new Set(isDay ? ["sun", "jupiter", "saturn"] : ["moon", "venus", "mars"]);
  if (mercuryIsDiurnal(sun, mercury) === isDay) m.add("mercury");
  return m;
}

export function essential(planet: string, sign: number, degree: number, isDay: boolean) {
  const [dayRuler, nightRuler, participating] = TRIPLICITY[sign % 4];
  const exaltSign = EXALTATION[planet]?.[0];
  const info: Record<string, boolean | string> = {
    domicile: DOMICILE[sign] === planet,
    exaltation: exaltSign === sign,
    triplicity: planet === (isDay ? dayRuler : nightRuler),
    triplicity_participating: planet === participating,
    term: termRuler(sign, degree) === planet,
    face: faceRuler(sign, degree) === planet,
    detriment: DOMICILE[(sign + 6) % 12] === planet,
    fall: exaltSign !== undefined && (exaltSign + 6) % 12 === sign,
  };
  info.peregrine = !["domicile", "exaltation", "triplicity", "triplicity_participating", "term", "face"].some((k) => info[k]);
  info.domicile_lord = DOMICILE[sign];
  info.term_lord = termRuler(sign, degree);
  return info;
}

function assessPlanet(chart: Chart, planet: string, members: Set<string>) {
  const p = chart.points[planet];
  const sun = chart.points.sun;
  const ess = essential(planet, p.sign, p.degree, chart.is_day);
  const breakdown: [string, number][] = [];
  for (const k of ["domicile", "exaltation", "triplicity", "term", "face", "detriment", "fall", "peregrine"]) {
    if (ess[k] === true) breakdown.push([k, SCORES[k]]);
  }
  const essentialScore = breakdown.reduce((s, [, v]) => s + v, 0);
  const acc: [string, number][] = [[`house_${p.house}`, HOUSE_SCORES[p.house]]];
  const speed = p.speed ?? 0;
  const retro = speed < 0;
  if (planet !== "sun" && planet !== "moon") acc.push(retro ? ["retrograde", SCORES.retrograde] : ["direct", SCORES.direct]);
  if (Math.abs(speed) > MEAN_SPEED[planet]) acc.push(["fast", SCORES.fast]);
  else if (Math.abs(speed) < MEAN_SPEED[planet]) acc.push(["slow", SCORES.slow]);
  const beams = planet !== "sun" && angularDistance(p.longitude, sun.longitude) < UNDER_BEAMS_DEG;
  if (beams) acc.push(["under_beams", SCORES.under_beams]);
  const inSect = members.has(planet);
  if (inSect) acc.push(["in_sect", SCORES.in_sect]);
  const maleficContrary = (planet === "mars" && chart.is_day) || (planet === "saturn" && !chart.is_day);
  if (maleficContrary) acc.push(["malefic_contrary_to_sect", SCORES.malefic_contrary_to_sect]);
  const rel = chart.relations?.planets?.[planet] ?? {};
  const received = Boolean(rel.received_by_domicile_lord);
  if (received) acc.push(["received", SCORES.received]);
  const contrary = chart.is_day ? "mars" : "saturn";
  const enc = rel.enclosure;
  const afflicted = (rel.overcome_by ?? []).includes(contrary) || Boolean(enc && [enc.before.planet, enc.after.planet].includes(contrary));
  if (planet !== contrary && afflicted) acc.push(["afflicted_by_contrary_malefic", SCORES.afflicted_by_contrary_malefic]);
  const accidentalScore = acc.reduce((s, [, v]) => s + v, 0);
  const strength = [1, 4, 7, 10].includes(p.house) ? "angular" : [2, 5, 8, 11].includes(p.house) ? "succedent" : "cadent";
  return {
    essential: ess,
    in_sect: inSect,
    malefic_contrary_to_sect: maleficContrary,
    house_strength: strength,
    aversion_to_ascendant: [2, 6, 8, 12].includes(p.house),
    under_beams: beams,
    retrograde: retro,
    received_by_domicile_lord: received,
    afflicted_by_contrary_malefic: afflicted && planet !== contrary,
    essential_score: essentialScore,
    accidental_score: accidentalScore,
    total_score: essentialScore + accidentalScore,
    score_breakdown: [...breakdown, ...acc],
  };
}

export function assessChart(chart: Chart) {
  const members = sectMembers(chart.is_day, chart.points.sun.longitude, chart.points.mercury.longitude);
  return Object.fromEntries(CLASSICAL.map((p) => [p, assessPlanet(chart, p, members)]));
}
