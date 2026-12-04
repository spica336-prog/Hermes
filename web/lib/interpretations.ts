// 解讀條目庫（第 4 階段）。目前全部是 Claude 起草、尚待占星師審閱的草稿（status: "draft"）。
// 欄位依產品規劃：id、觸發條件、標籤、專業版文字、客戶版文字、強度修正、來源、狀態。

export type Rule = {
  id: string;
  condition: string; // 人看得懂的觸發條件
  tags: string[];
  pro: string; // 專業版：給占星師看的技法說明
  client: string; // 客戶版：可以直接念給客戶聽的白話
  strength: number; // 強度修正：-2 到 +2，與主星狀態一起決定語氣
  source: string;
  status: "draft" | "reviewed";
};

const SRC_LOT = "Vettius Valens《Anthology》II.20、IV.4；Paulus Alexandrinus《Introduction》23；Chris Brennan《Hellenistic Astrology》第 16 章";

const FORTUNE: [string, string, string[], number][] = [
  ["幸運點在第 1 宮：身體、外貌與生命力是這張盤的物質重心，際遇常直接作用在本人身上。", "你的運氣和身體狀態綁在一起。精神好、身體顧得好的時候，外在機會也會跟著來；反過來說，身體是最值得投資的本錢。", ["健康", "自我"], 1],
  ["幸運點在第 2 宮：生計、財物與可支配資源是際遇最直接顯現的地方，金錢起伏較明顯。", "生活中很多好壞變化會反映在錢上。理財習慣和收入來源的穩定度，是你特別需要經營的部分。", ["財務"], 1],
  ["幸運點在第 3 宮（果宮）：際遇透過手足、鄰里、短程往來與日常溝通而來，力量較分散。", "機會常來自身邊的人和日常小事，例如兄弟姊妹、同學、鄰居，或一次隨口的聊天。多走動、多聯絡會帶來好運。", ["人際", "溝通"], 0],
  ["幸運點在第 4 宮：家庭、居所、土地與父母是物質際遇的根基，晚年與不動產主題突出。", "家和根基對你特別重要。住的地方、家人的支持、房產或家族資源，會深深影響你的生活品質。", ["家庭"], 1],
  ["幸運點在第 5 宮：子女、創作、娛樂與喜悅之事帶來際遇，屬吉宮，整體偏順。", "開心的事會為你帶來好運，例如創作、興趣、和孩子有關的事。讓生活保有樂趣，本身就是在累積福氣。", ["子女", "創作"], 1],
  ["幸運點在第 6 宮（凶宮、果宮）：際遇與勞務、疾病、從屬關係相關，身體與工作負擔需留意。", "生活的起伏常和工作壓力、身體小毛病有關。建立規律作息、別硬撐，是讓運勢穩下來的關鍵。", ["健康", "工作"], -1],
  ["幸運點在第 7 宮：伴侶、合夥與公開對手主導際遇，重大物質變化常透過他人發生。", "你的際遇很大一部分透過別人而來，特別是伴侶和合作夥伴。選對合作對象，對你的生活影響很大。", ["感情", "合作"], 1],
  ["幸運點在第 8 宮（凶宮）：際遇牽涉死亡、繼承、他人資源與危機，起伏較劇烈。", "生活中可能遇到幾次大轉折，也可能透過繼承、保險、配偶的資源而受益。面對變動時保持彈性，常能化危機為轉機。", ["危機", "他人資源"], -1],
  ["幸運點在第 9 宮（果宮）：際遇來自遠方、異地、宗教、學問與長途旅行。", "好機會常在遠方，例如出國、搬到外地、進修或信仰相關的事物。眼界放寬，路就會變寬。", ["遠行", "學習"], 0],
  ["幸運點在第 10 宮：物質際遇與職業、地位、公眾聲望緊密相連，是最顯著的位置之一。", "你的運氣和事業、社會地位緊緊相連。在工作上被看見、被肯定，會直接改善你的整體生活。", ["事業", "名聲"], 2],
  ["幸運點在第 11 宮（善靈之宮）：朋友、贊助者與團體帶來際遇，傳統上極為吉利。", "貴人運很好。朋友、前輩、社群常在關鍵時刻幫上忙，好好經營人脈會得到很多回報。", ["人際", "助力"], 2],
  ["幸運點在第 12 宮（惡靈之宮）：際遇與隱藏之事、損耗、孤立或暗中的阻礙相關，物質上易有不明的流失。", "有些事情在暗處影響你的運勢，例如沒注意到的開銷、隱藏的壓力或身體的小警訊。定期檢查、獨處沉澱，反而能幫你守住福氣。", ["隱藏", "損耗"], -2],
];

const SPIRIT: [string, string, string[], number][] = [
  ["精神點在第 1 宮：意志與主動性集中在自我形塑，行動以個人目標為核心。", "你是靠自己決定方向的人。清楚知道自己要什麼的時候，你的行動力最強。", ["自我"], 1],
  ["精神點在第 2 宮：心智與志向投注在謀生、累積資源與價值的建立。", "你會主動經營自己的收入和資產，賺錢的方式最好是你真心認同的事。", ["財務", "事業"], 1],
  ["精神點在第 3 宮（果宮）：心智活動偏向溝通、書寫、學習與日常往來，志業可能與表達有關。", "你的熱情在溝通、寫作、學習或教學上。把想法說出來、寫下來，常會打開新的路。", ["溝通", "學習"], 0],
  ["精神點在第 4 宮：志向扎根於家庭、家族事業、土地或內在安全感的建立。", "你做事最在乎的是根基和歸屬感，家族事業、居家相關的工作，或打造自己的安身之處都會吸引你。", ["家庭", "事業"], 1],
  ["精神點在第 5 宮：意志投入在創作、表演、娛樂與子女，喜悅是行動的動力。", "你為了熱愛的事而行動，創作、表演、和孩子相關的工作都很適合。做自己喜歡的事，才會走得長久。", ["創作", "子女"], 1],
  ["精神點在第 6 宮（凶宮、果宮）：志向與服務、勞務、醫療照護相關，也可能感到被工作綁住。", "你很能在照顧別人、服務性的工作中發揮，但要小心責任太多、把自己累壞。替自己留下選擇權很重要。", ["工作", "健康"], -1],
  ["精神點在第 7 宮：心智與行動透過伴侶、合夥與一對一關係展開，志業常與他人共同完成。", "你和別人搭檔時最能發揮。合夥、顧問、需要一對一面對客戶的工作，都適合你。", ["合作", "感情"], 1],
  ["精神點在第 8 宮（凶宮）：心智關注生死、危機、隱密知識與他人資源，志向帶有探究與轉化的性質。", "你對深層的議題很有興趣，例如心理、生死、財務管理或研究調查。這條路不輕鬆，但能讓你看見別人看不見的東西。", ["危機", "研究"], -1],
  ["精神點在第 9 宮（果宮）：志向朝向哲學、宗教、高等教育、異地與遠行。", "你追求意義和更大的視野，學術、宗教、出版、旅行或跨國的工作都會吸引你。", ["學習", "遠行"], 0],
  ["精神點在第 10 宮：意志直接展現在職業與公眾成就，是志業最顯著的位置。", "事業是你人生的主軸。你有很強的企圖心，也有機會在自己的領域做出被看見的成績。", ["事業", "名聲"], 2],
  ["精神點在第 11 宮（善靈之宮）：志向透過朋友、團體與贊助者實現，傳統上極為吉利。", "你的理想常靠團隊和人脈實現。參與社群、和志同道合的人合作，能讓你走得又快又遠。", ["助力", "人際"], 2],
  ["精神點在第 12 宮（惡靈之宮）：心智活動偏向幕後、孤獨或隱蔽之處，主動作為容易受阻或不被看見。", "你的努力常在幕後，一開始不容易被看見。適合需要沉潛、專注或獨立作業的工作，時間久了自然會累積成果。", ["隱藏"], -2],
];

export const RULES: Rule[] = [
  ...FORTUNE.map(([pro, client, tags, strength], i) => ({
    id: `fortune.house.${i + 1}`, condition: `幸運點落第 ${i + 1} 宮`, tags: ["幸運點", ...tags], pro, client, strength, source: SRC_LOT, status: "draft" as const,
  })),
  ...SPIRIT.map(([pro, client, tags, strength], i) => ({
    id: `spirit.house.${i + 1}`, condition: `精神點落第 ${i + 1} 宮`, tags: ["精神點", ...tags], pro, client, strength, source: SRC_LOT, status: "draft" as const,
  })),
];

/** 主星狀態對語氣的修正（依主星能否看見該點、主星分數） */
export function rulerModifier(witnesses: boolean, score: number | null, lotName: string, rulerName: string) {
  const s = score ?? 0;
  if (!witnesses) {
    return {
      pro: `${lotName}的主星${rulerName}與${lotName}不合意（看不見），主題的推動力較弱，事情常繞路或延遲才實現。`,
      client: "這方面的事情比較常需要繞一點路，給它多一點時間，不要因為一時沒進展就放棄。",
    };
  }
  if (s >= 10) {
    return {
      pro: `${lotName}主星${rulerName}看得見${lotName}且狀態良好（${s} 分），上述主題容易得到具體支持與實現。`,
      client: "這方面的條件很不錯，只要願意投入，通常能看到具體成果。",
    };
  }
  if (s <= -5) {
    return {
      pro: `${lotName}主星${rulerName}看得見${lotName}但狀態困難（${s} 分），主題會被持續關注，過程卻多阻力或品質不穩。`,
      client: "你會一直很在意這方面的事，但過程可能比較辛苦。按部就班、別急著求快，結果會比較穩。",
    };
  }
  return {
    pro: `${lotName}主星${rulerName}看得見${lotName}，狀態中等（${s} 分），主題能運作，成果取決於後天經營。`,
    client: "這方面有機會，也需要你自己用心經營，努力會反映在結果上。",
  };
}

// ── 其餘條目（行星落宮、行星狀態、其餘赫密斯點、時運） ─────────────────

import { CONDITION_SOURCE, CONDITIONS } from "./readings/conditions";
import { OTHER_LOT_SOURCE, OTHER_LOTS } from "./readings/other-lots";
import { PLANET_HOUSE_SOURCE, PLANET_IN_HOUSE } from "./readings/planets-in-houses";
import { LORD_IN_HOUSE, PROFECTION_HOUSE, RELEASING, TIMING_SOURCE } from "./readings/timing";
import { TARGET_THEME, TRANSIT_ASPECT, TRANSIT_ECLIPSE, TRANSIT_INGRESS, TRANSIT_SOURCE, TRANSIT_STATION } from "./readings/transits";
import { ASC_SIGN, FORTUNE_SPIRIT, FOUNDATION_SOURCE, LORD_OF_YEAR, SECT } from "./readings/foundations";

const PLANET_ZH: Record<string, string> = {
  sun: "太陽", moon: "月亮", mercury: "水星", venus: "金星", mars: "火星", jupiter: "木星", saturn: "土星",
};
const LOT_ZH: Record<string, string> = { eros: "愛欲點", necessity: "必然點", courage: "勇氣點", victory: "勝利點", nemesis: "報應點" };
const SIGN_ZH = ["白羊", "金牛", "雙子", "巨蟹", "獅子", "處女", "天秤", "天蠍", "射手", "摩羯", "水瓶", "雙魚"];
const REL_ZH: Record<string, string> = { conjunction: "同星座", sextile: "六分", square: "四分", trine: "三分", opposition: "對分", aversion: "不合意" };
const houseTone = (h: number) => ([6, 8, 12].includes(h) ? -1 : [1, 10, 11].includes(h) ? 1 : 0);

RULES.push(
  ...Object.entries(PLANET_IN_HOUSE).flatMap(([planet, rows]) =>
    rows.map(([pro, client], i) => ({
      id: `planet.${planet}.house.${i + 1}`, condition: `${PLANET_ZH[planet]}落第 ${i + 1} 宮`, tags: ["行星落宮", PLANET_ZH[planet]],
      pro, client, strength: houseTone(i + 1), source: PLANET_HOUSE_SOURCE, status: "draft" as const,
    })),
  ),
  ...Object.entries(CONDITIONS).map(([key, c]) => ({
    id: `condition.${key}`, condition: `行星${c.label}`, tags: ["行星狀態"], pro: c.pro, client: c.client,
    strength: c.strength, source: CONDITION_SOURCE, status: "draft" as const,
  })),
  ...Object.entries(OTHER_LOTS).flatMap(([lot, rows]) =>
    rows.map(([pro, client, strength], i) => ({
      id: `${lot}.house.${i + 1}`, condition: `${LOT_ZH[lot]}落第 ${i + 1} 宮`, tags: [LOT_ZH[lot]],
      pro, client, strength, source: OTHER_LOT_SOURCE, status: "draft" as const,
    })),
  ),
  ...PROFECTION_HOUSE.map(([pro, client], i) => ({
    id: `profection.house.${i + 1}`, condition: `小限到第 ${i + 1} 宮`, tags: ["小限"], pro, client,
    strength: houseTone(i + 1), source: TIMING_SOURCE, status: "draft" as const,
  })),
  ...LORD_IN_HOUSE.map(([pro, client], i) => ({
    id: `profection.lord.house.${i + 1}`, condition: `年主星在本命第 ${i + 1} 宮`, tags: ["小限"], pro, client,
    strength: houseTone(i + 1), source: TIMING_SOURCE, status: "draft" as const,
  })),
  ...Object.entries(RELEASING).map(([key, r]) => ({
    id: `releasing.${key}`, condition: `黃道釋放：${{ peak_strongest: "最強頂峰期", peak: "頂峰期", quiet: "平穩期", loosing: "解開束縛", spirit: "從精神點釋放", fortune: "從幸運點釋放" }[key]}`,
    tags: ["黃道釋放"], pro: r.pro, client: r.client, strength: key.startsWith("peak") ? 1 : 0, source: TIMING_SOURCE, status: "draft" as const,
  })),
  ...Object.entries(SECT).map(([key, [pro, client]]) => ({
    id: `sect.${key}`, condition: key === "day" ? "日生盤" : "夜生盤", tags: ["生命基調"], pro, client, strength: 0,
    source: FOUNDATION_SOURCE, status: "draft" as const,
  })),
  ...ASC_SIGN.map(([pro, client], i) => ({
    id: `asc.sign.${i}`, condition: `上升${SIGN_ZH[i]}`, tags: ["生命基調", "上升"], pro, client, strength: 0,
    source: FOUNDATION_SOURCE, status: "draft" as const,
  })),
  ...Object.entries(FORTUNE_SPIRIT).map(([key, [pro, client, strength]]) => ({
    id: `fortune_spirit.${key}`, condition: `幸運點與精神點${REL_ZH[key]}`, tags: ["幸運點", "精神點"], pro, client, strength,
    source: SRC_LOT, status: "draft" as const,
  })),
  ...Object.entries(TRANSIT_INGRESS).flatMap(([planet, rows]) =>
    rows.map(([pro, client], i) => ({
      id: `transit.${planet}.ingress.${i + 1}`, condition: `行運${PLANET_ZH[planet]}進入第 ${i + 1} 宮`, tags: ["行運"], pro, client,
      strength: planet === "jupiter" ? 1 : -1, source: TRANSIT_SOURCE, status: "draft" as const,
    })),
  ),
  ...Object.entries(TRANSIT_STATION).flatMap(([planet, d]) =>
    Object.entries(d).map(([dir, [pro, client]]) => ({
      id: `transit.${planet}.station.${dir}`, condition: `${PLANET_ZH[planet]}停滯轉${dir === "retrograde" ? "逆行" : "順行"}`, tags: ["行運"], pro, client,
      strength: dir === "retrograde" ? -1 : 0, source: TRANSIT_SOURCE, status: "draft" as const,
    })),
  ),
  ...Object.entries(TRANSIT_ASPECT).flatMap(([planet, d]) =>
    Object.entries(d).map(([asp, [pro, client]]) => ({
      id: `transit.${planet}.${asp}`, condition: `行運${PLANET_ZH[planet]}${REL_ZH[asp] === "同星座" ? "合相" : REL_ZH[asp]}本命點（{t} 為本命點，{m} 為它的主題）`, tags: ["行運"], pro, client,
      strength: ["trine", "sextile"].includes(asp) || (planet === "jupiter" && asp === "conjunction") ? 1 : -1, source: TRANSIT_SOURCE, status: "draft" as const,
    })),
  ),
  ...Object.entries(TRANSIT_ECLIPSE).map(([kind, [pro, client]]) => ({
    id: `transit.eclipse.${kind}`, condition: `${kind === "solar" ? "日食" : "月食"}（{h} 為宮位，{m} 為宮位主題）`, tags: ["行運"], pro, client,
    strength: 0, source: TRANSIT_SOURCE, status: "draft" as const,
  })),
  ...Object.entries(LORD_OF_YEAR).map(([planet, [pro, client]]) => ({
    id: `profection.lord.${planet}`, condition: `年主星是${PLANET_ZH[planet]}`, tags: ["小限"], pro, client, strength: 0,
    source: TIMING_SOURCE, status: "draft" as const,
  })),
);

export function rule(id: string) {
  return RULES.find((r) => r.id === id);
}

/** 行星狀態要提的條目：本質狀態一項，加上重要的偶然狀態 */
export function conditionRules(planet: string, d: { essential: Record<string, unknown>; malefic_contrary_to_sect: boolean; retrograde: boolean; under_beams: boolean; received_by_domicile_lord: boolean; afflicted_by_contrary_malefic: boolean; in_sect: boolean; house_strength: string; aversion_to_ascendant: boolean }) {
  const keys: string[] = [];
  const e = d.essential;
  const ess = ["domicile", "exaltation", "detriment", "fall", "triplicity", "peregrine"].find((k) => e[k] === true);
  if (ess) keys.push(ess);
  if (d.malefic_contrary_to_sect) keys.push("malefic_contrary_to_sect");
  else if (d.in_sect && ["mars", "saturn", "jupiter", "venus"].includes(planet)) keys.push("in_sect");
  if (d.retrograde) keys.push("retrograde");
  if (d.under_beams) keys.push("under_beams");
  if (d.received_by_domicile_lord) keys.push("received");
  if (d.afflicted_by_contrary_malefic) keys.push("afflicted_by_contrary_malefic");
  if (d.house_strength === "angular") keys.push("angular");
  if (d.aversion_to_ascendant) keys.push("cadent_bad");
  return keys.map((k) => rule(`condition.${k}`)!).filter(Boolean);
}

export const fill = (text: string, planet: string) => text.replaceAll("{p}", PLANET_ZH[planet] ?? planet);

export { TARGET_THEME };
/** 把條目中的 {t}、{m}、{h} 換成實際的本命點、主題與宮位 */
export const fillVars = (text: string, vars: Record<string, string | number>) =>
  text.replace(/\{(\w)\}/g, (all, k: string) => (vars[k] != null ? String(vars[k]) : all));
