// 中文名稱、符號與格式化。

export const SIGNS = ["白羊", "金牛", "雙子", "巨蟹", "獅子", "處女", "天秤", "天蠍", "射手", "摩羯", "水瓶", "雙魚"];
// 加上 U+FE0E（文字呈現），避免在 Windows、手機上變成彩色表情符號
export const SIGN_GLYPHS = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"].map((g) => g + "\uFE0E");
export const ELEMENT = ["fire", "earth", "air", "water"] as const;

export const PLANETS: Record<string, string> = {
  sun: "太陽", moon: "月亮", mercury: "水星", venus: "金星", mars: "火星", jupiter: "木星",
  saturn: "土星", uranus: "天王星", neptune: "海王星", pluto: "冥王星", node: "北交點",
};
export const PLANET_GLYPHS: Record<string, string> = {
  sun: "☉", moon: "☽", mercury: "☿", venus: "♀", mars: "♂", jupiter: "♃", saturn: "♄",
  uranus: "♅", neptune: "♆", pluto: "♇", node: "☊",
};
for (const k of Object.keys(PLANET_GLYPHS)) PLANET_GLYPHS[k] += "\uFE0E";
export const CLASSICAL = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];
export const ALL_PLANETS = [...CLASSICAL, "uranus", "neptune", "pluto"];

export const LOTS: Record<string, string> = {
  fortune: "幸運點", spirit: "精神點", eros: "愛欲點", necessity: "必然點",
  courage: "勇氣點", victory: "勝利點", nemesis: "報應點",
};
export const LOT_THEMES: Record<string, string> = {
  fortune: "肉身、健康、物質、外在際遇",
  spirit: "心智、意志、志業、主動選擇",
  eros: "渴望、喜好、愛戀",
  necessity: "束縛、競爭、不得不然",
  courage: "膽量、行動、衝突",
  victory: "信念、成就、助力",
  nemesis: "隱患、失去、業力",
};

export const ASPECTS: Record<string, string> = {
  conjunction: "合相", sextile: "六分", square: "四分", trine: "三分", opposition: "對分", aversion: "不合意",
};

export const SCORE_LABELS: Record<string, string> = {
  domicile: "入廟", exaltation: "入旺", triplicity: "三分性主星", term: "在自己的界", face: "在自己的外觀",
  detriment: "落陷", fall: "入弱", peregrine: "遊走（無本質尊貴）",
  direct: "順行", retrograde: "逆行", fast: "速度快於平均", slow: "速度慢於平均",
  under_beams: "在太陽光束下", in_sect: "屬於本盤陣營", malefic_contrary_to_sect: "不屬本盤陣營的凶星",
  received: "被廟主接納", afflicted_by_contrary_malefic: "被不同陣營凶星主宰或圍攻",
};

export function scoreLabel(key: string): string {
  if (key.startsWith("house_")) return `第 ${key.slice(6)} 宮`;
  return SCORE_LABELS[key] ?? key;
}

export function formatPos(longitude: number): string {
  const sign = Math.floor(longitude / 30) % 12;
  const within = longitude % 30;
  let deg = Math.floor(within);
  let min = Math.round((within - deg) * 60);
  if (min === 60) {
    deg += 1;
    min = 0;
  }
  return `${SIGNS[sign]} ${deg}°${String(min).padStart(2, "0")}′`;
}

export const HOUSE_TOPICS: Record<number, string> = {
  1: "自我、身體", 2: "財務、資源", 3: "手足、溝通", 4: "家庭、根基", 5: "子女、創作", 6: "健康、勞務",
  7: "伴侶、合作", 8: "危機、他人資源", 9: "信仰、遠行", 10: "事業、名聲", 11: "朋友、助力", 12: "隱藏、損耗",
};

// 主題切換：每個主題要看的宮位與赫密斯點
export const TOPICS: Record<string, { label: string; houses: number[]; lots: string[] }> = {
  love: { label: "感情", houses: [5, 7], lots: ["eros"] },
  career: { label: "事業", houses: [10, 6], lots: ["spirit", "fortune"] },
  money: { label: "財務", houses: [2, 8, 11], lots: ["fortune"] },
  health: { label: "健康", houses: [1, 6], lots: ["fortune"] },
};

// 星座主星（托勒密廟主）
export const SIGN_RULERS = ["mars", "venus", "mercury", "moon", "sun", "mercury", "venus", "mars", "jupiter", "saturn", "saturn", "jupiter"];

export const RELATIONS: Record<string, string> = { ...ASPECTS, same_sign: "同星座" };

export function elementOf(sign: number): (typeof ELEMENT)[number] {
  return ELEMENT[sign % 4];
}

// 主宰（overcoming）：位於對方往後數第 10 或第 11 個星座
export const OVERCOMING: Record<string, string> = {
  superior_square: "上位四分", superior_sextile: "上位六分",
};
