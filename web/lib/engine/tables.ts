// 本質尊貴查表（與 calc/hermes_calc/tables.py 相同）。星座 0 白羊 … 11 雙魚。

export const CLASSICAL = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];
export const DOMICILE = ["mars", "venus", "mercury", "moon", "sun", "mercury", "venus", "mars", "jupiter", "saturn", "saturn", "jupiter"];
export const EXALTATION: Record<string, [number, number]> = {
  sun: [0, 19], moon: [1, 3], mercury: [5, 15], venus: [11, 27], mars: [9, 28], jupiter: [3, 15], saturn: [6, 21],
};
export const TRIPLICITY: Record<number, [string, string, string]> = {
  0: ["sun", "jupiter", "saturn"],
  1: ["venus", "moon", "mars"],
  2: ["saturn", "mercury", "jupiter"],
  3: ["venus", "mars", "moon"],
};
export const EGYPTIAN_TERMS: [string, number][][] = [
  [["jupiter", 6], ["venus", 12], ["mercury", 20], ["mars", 25], ["saturn", 30]],
  [["venus", 8], ["mercury", 14], ["jupiter", 22], ["saturn", 27], ["mars", 30]],
  [["mercury", 6], ["jupiter", 12], ["venus", 17], ["mars", 24], ["saturn", 30]],
  [["mars", 7], ["venus", 13], ["mercury", 19], ["jupiter", 26], ["saturn", 30]],
  [["jupiter", 6], ["venus", 11], ["saturn", 18], ["mercury", 24], ["mars", 30]],
  [["mercury", 7], ["venus", 17], ["jupiter", 21], ["mars", 28], ["saturn", 30]],
  [["saturn", 6], ["mercury", 14], ["jupiter", 21], ["venus", 28], ["mars", 30]],
  [["mars", 7], ["venus", 11], ["mercury", 19], ["jupiter", 24], ["saturn", 30]],
  [["jupiter", 12], ["venus", 17], ["mercury", 21], ["saturn", 26], ["mars", 30]],
  [["mercury", 7], ["jupiter", 14], ["venus", 22], ["saturn", 26], ["mars", 30]],
  [["mercury", 7], ["venus", 13], ["jupiter", 20], ["mars", 25], ["saturn", 30]],
  [["venus", 12], ["jupiter", 16], ["mercury", 19], ["mars", 28], ["saturn", 30]],
];
export const CHALDEAN = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];

export function faceRuler(sign: number, degree: number) {
  return CHALDEAN[(2 + sign * 3 + Math.floor(degree / 10)) % 7];
}

export function termRuler(sign: number, degree: number) {
  for (const [ruler, end] of EGYPTIAN_TERMS[sign]) if (degree < end) return ruler;
  return EGYPTIAN_TERMS[sign][4][0];
}

export function mod(a: number, m: number) {
  return ((a % m) + m) % m;
}

export function round(x: number, digits: number) {
  const f = 10 ** digits;
  return Math.round(x * f) / f;
}
