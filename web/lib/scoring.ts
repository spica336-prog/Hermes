// 行星評分的配分：引擎依規格書的預設值計分並回傳明細（score_breakdown），
// 占星師調整配分後，在這裡依明細重新加總，分數、最強／最弱行星與解讀語氣都跟著變。

import type { Analysis } from "./api";

export const DEFAULT_SCORES: Record<string, number> = {
  domicile: 5, exaltation: 4, triplicity: 3, term: 2, face: 1, detriment: -5, fall: -4, peregrine: -5,
  direct: 4, retrograde: -5, fast: 2, slow: -2, under_beams: -4, in_sect: 2, malefic_contrary_to_sect: -2,
  received: 2, afflicted_by_contrary_malefic: -3,
  house_1: 5, house_2: 3, house_3: 1, house_4: 4, house_5: 3, house_6: -2,
  house_7: 4, house_8: -2, house_9: 2, house_10: 5, house_11: 4, house_12: -5,
};

export const SCORE_GROUPS: { title: string; keys: string[] }[] = [
  { title: "本質尊貴", keys: ["domicile", "exaltation", "triplicity", "term", "face", "detriment", "fall", "peregrine"] },
  { title: "偶然狀態", keys: ["direct", "retrograde", "fast", "slow", "under_beams", "in_sect", "malefic_contrary_to_sect", "received", "afflicted_by_contrary_malefic"] },
  { title: "宮位", keys: Array.from({ length: 12 }, (_, i) => `house_${i + 1}`) },
];

const ESSENTIAL = new Set(SCORE_GROUPS[0].keys);

export type ScoreWeights = Record<string, number>;
let weights: ScoreWeights = {};

export function setScoreWeights(w: ScoreWeights | null | undefined) {
  weights = {};
  for (const [k, v] of Object.entries(w ?? {})) {
    if (k in DEFAULT_SCORES && Number.isFinite(v) && v !== DEFAULT_SCORES[k]) weights[k] = v;
  }
}

export function currentScoreWeights() {
  return weights;
}

export const weightOf = (key: string) => weights[key] ?? DEFAULT_SCORES[key];
export const isCustomScoring = () => Object.keys(weights).length > 0;

/** 依目前配分重新加總分數（原地修改後回傳） */
export function rescore<T extends Analysis>(chart: T): T {
  if (!isCustomScoring()) return chart;
  for (const d of Object.values(chart.dignities)) {
    d.score_breakdown = d.score_breakdown.map(([k, v]) => [k, k in DEFAULT_SCORES ? weightOf(k) : v]);
    d.essential_score = d.score_breakdown.filter(([k]) => ESSENTIAL.has(k)).reduce((s, [, v]) => s + v, 0);
    d.accidental_score = d.score_breakdown.filter(([k]) => !ESSENTIAL.has(k)).reduce((s, [, v]) => s + v, 0);
    d.total_score = d.essential_score + d.accidental_score;
  }
  for (const lot of Object.values(chart.lots)) {
    if (lot && typeof lot === "object" && "ruler" in lot) lot.ruler_total_score = chart.dignities[lot.ruler]?.total_score ?? null;
  }
  const pf = chart.timing?.profection;
  if (pf) pf.lord_total_score = chart.dignities[pf.lord_of_year]?.total_score ?? null;
  return chart;
}
