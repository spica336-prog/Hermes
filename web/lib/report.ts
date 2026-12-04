// 客戶解盤報告（v2）：依規劃書的章節順序，把星盤與解讀條目組成可編修的文字。
// 每一章是純文字段落，占星師可以整章改寫；改寫後的文字存在客戶資料裡。

import type { Analysis, Period } from "./api";
import { conditionRules, fill, rule, rulerModifier } from "./interpretations";
import { CLASSICAL, LOTS, PLANETS, SIGN_RULERS, SIGNS, TOPICS } from "./labels";
import { eventRuleId, eventText, eventTitle, majorEvents, monthTheme } from "./transit-text";

export type Mode = "pro" | "client";
export type Block = { title?: string; paras: string[] };

export const CHAPTERS: { key: string; title: string; editable: boolean; hint: string }[] = [
  { key: "cover", title: "封面", editable: false, hint: "姓名、出生資料、星盤圖" },
  { key: "foundation", title: "生命基調", editable: true, hint: "日生／夜生、上升星座與命主星" },
  { key: "gifts", title: "天賦與功課", editable: true, hint: "最強與最弱的行星" },
  { key: "body_mind", title: "身與心", editable: true, hint: "幸運點與精神點" },
  { key: "topics", title: "你關心的主題", editable: true, hint: "感情、事業、財務、健康，可勾選" },
  { key: "stages", title: "人生階段", editable: true, hint: "黃道釋放的目前章節" },
  { key: "year", title: "未來一年的重點時間", editable: true, hint: "本年小限、年主星、每月重點、重點行運、黃道釋放的時期轉換" },
  { key: "closing", title: "占星師的話", editable: true, hint: "你自己寫的結語" },
  { key: "appendix", title: "附錄：星盤數據", editable: false, hint: "行星表、分數、赫密斯點、時間線" },
];

export type ReportState = {
  on: string;
  mode: Mode;
  chapters: string[];
  topics: string[];
  overrides: Record<string, string>;
  closing: string;
  astrologer: string;
  reviewedOnly?: boolean; // 只用已審條目
};

export type ReportVersion = { saved_at: string; label: string; state: ReportState };
export type ReportDoc = ReportState & { updated_at?: string; versions?: ReportVersion[] };

export function defaultReport(on: string): ReportDoc {
  return {
    on,
    mode: "client",
    chapters: CHAPTERS.filter((c) => c.key !== "appendix").map((c) => c.key),
    topics: [],
    overrides: {},
    closing: "",
    astrologer: "",
  };
}

// buildChapter 時設定：只用已審條目
let reviewedOnly = false;
const usable = (status: string) => !reviewedOnly || status === "reviewed";

const pick = (id: string, mode: Mode, planet?: string) => {
  const r = rule(id);
  if (!r || !usable(r.status)) return null;
  const t = mode === "pro" ? r.pro : r.client;
  return planet ? fill(t, planet) : t;
};
const keep = (xs: (string | null | undefined | false)[]) => xs.filter((x): x is string => !!x);
const score = (n: number | null | undefined) => (n == null ? "" : `（${n > 0 ? "+" : ""}${n} 分）`);

function planetParas(chart: Analysis, p: string, mode: Mode, onlyConditions?: (s: number) => boolean) {
  const conds = conditionRules(p, chart.dignities[p]).filter((r) => usable(r.status) && (!onlyConditions || onlyConditions(r.strength)));
  return keep([
    pick(`planet.${p}.house.${chart.points[p].house}`, mode, p),
    ...conds.map((r) => fill(mode === "pro" ? r.pro : r.client, p)),
  ]);
}

const where = (chart: Analysis, p: string) => `第 ${chart.points[p].house} 宮・${SIGNS[chart.points[p].sign]}`;

function foundation(chart: Analysis, mode: Mode): Block[] {
  const asc = chart.ascendant.sign;
  const lord = SIGN_RULERS[asc];
  return [
    { title: chart.is_day ? "白天出生" : "夜晚出生", paras: keep([pick(`sect.${chart.is_day ? "day" : "night"}`, mode)]) },
    { title: `上升${SIGNS[asc]}`, paras: keep([pick(`asc.sign.${asc}`, mode)]) },
    {
      title: `命主星${PLANETS[lord]}・${where(chart, lord)}`,
      paras: [
        mode === "pro"
          ? `上升主星${PLANETS[lord]}落${where(chart, lord)}${score(chart.dignities[lord].total_score)}，代表命主的生命方向。`
          : `${PLANETS[lord]}是你這張盤的「船長」，它所在的位置說明你的人生重心常落在哪裡。`,
        ...planetParas(chart, lord, mode),
      ],
    },
  ];
}

function ranked(chart: Analysis) {
  return [...CLASSICAL].sort((a, b) => chart.dignities[b].total_score - chart.dignities[a].total_score);
}

function gifts(chart: Analysis, mode: Mode): Block[] {
  const r = ranked(chart);
  const best = r[0];
  const worst = r[r.length - 1];
  return [
    {
      title: `最有力的行星：${PLANETS[best]}・${where(chart, best)}`,
      paras: [
        mode === "pro"
          ? `七顆行星中總分最高的是${PLANETS[best]}${score(chart.dignities[best].total_score)}，是盤中最能穩定發揮的資源。`
          : `${PLANETS[best]}是你盤裡狀態最好的行星，代表你最能依靠、最容易發揮的天賦。`,
        ...planetParas(chart, best, mode, (s) => s >= 0),
      ],
    },
    {
      title: `最需要用心的行星：${PLANETS[worst]}・${where(chart, worst)}`,
      paras: [
        mode === "pro"
          ? `總分最低的是${PLANETS[worst]}${score(chart.dignities[worst].total_score)}，其主題較易受阻或品質不穩。`
          : `${PLANETS[worst]}是你盤裡比較辛苦的行星，它代表的事情需要多花一點力氣。這不是缺點，而是你這一生特別會在這裡學到東西的地方。`,
        ...planetParas(chart, worst, mode, (s) => s <= 0),
      ],
    },
  ];
}

function bodyMind(chart: Analysis, mode: Mode): Block[] {
  const blocks: Block[] = (["fortune", "spirit"] as const).map((k) => {
    const lot = chart.lots[k];
    const mod = rulerModifier(lot.ruler_witnesses, lot.ruler_total_score, LOTS[k], PLANETS[lot.ruler]);
    return {
      title: `${LOTS[k]}・第 ${lot.house} 宮・${SIGNS[lot.sign]}`,
      paras: keep([
        k === "fortune"
          ? mode === "pro" ? "幸運點代表身體、物質與外在際遇。" : "幸運點看的是「生活交給你的事」：身體、物質條件和外在際遇。"
          : mode === "pro" ? "精神點代表心智、意志與主動追求的事業。" : "精神點看的是「你主動追求的事」：想法、意志和志業。",
        pick(`${k}.house.${lot.house}`, mode),
        mode === "pro" ? mod.pro : mod.client,
      ]),
    };
  });
  blocks.push({ title: "兩者的關係", paras: keep([pick(`fortune_spirit.${chart.lots.fortune_spirit_relation}`, mode)]) });
  return blocks;
}

function topics(chart: Analysis, mode: Mode, keys: string[]): Block[] {
  const houseSign = (h: number) => (chart.ascendant.sign + h - 1) % 12;
  return keys.filter((k) => TOPICS[k]).map((k) => {
    const t = TOPICS[k];
    const rulers = t.houses.map((h) => SIGN_RULERS[houseSign(h)]);
    const planets = CLASSICAL.filter((p) => t.houses.includes(chart.points[p].house) || rulers.includes(p));
    const lots = t.lots.filter((l) => !["fortune", "spirit"].includes(l));
    const intro = mode === "pro"
      ? `看第 ${t.houses.join("、")} 宮：` + t.houses.map((h, i) => `第 ${h} 宮${SIGNS[houseSign(h)]}，主星${PLANETS[rulers[i]]}落${where(chart, rulers[i])}${score(chart.dignities[rulers[i]].total_score)}`).join("；") + "。"
      : `和${t.label}有關的行星有：${planets.map((p) => PLANETS[p]).join("、")}。`;
    return {
      title: t.label,
      paras: keep([
        intro,
        ...planets.map((p) => pick(`planet.${p}.house.${chart.points[p].house}`, mode, p)),
        ...lots.map((l) => pick(`${l}.house.${chart.lots[l].house}`, mode)),
      ]),
    };
  });
}

const zrKey = (p: { fortune_angle: string | null; loosing_of_bond: boolean }) =>
  p.loosing_of_bond ? "loosing" : p.fortune_angle ?? "quiet";
const zrLabel = (p: Period) =>
  p.loosing_of_bond ? "解開束縛" : p.fortune_angle === "peak_strongest" ? "最強頂峰期" : p.fortune_angle === "peak" ? "頂峰期" : "平穩期";

function stages(chart: Analysis, mode: Mode): Block[] {
  return (["spirit", "fortune"] as const).flatMap((lot) => {
    const c = chart.timing.releasing[lot].current;
    if (!c) return [];
    return [{
      title: `從${LOTS[lot]}釋放：${SIGNS[c.level1.sign]}（${c.level1.start.slice(0, 4)}–${c.level1.end.slice(0, 4)}）`,
      paras: keep([
        pick(`releasing.${lot}`, mode),
        `第 1 層 ${SIGNS[c.level1.sign]}，${c.level1.start} 到 ${c.level1.end}，${zrLabel(c.level1)}。` + (pick(`releasing.${zrKey(c.level1)}`, mode) ?? ""),
        `第 2 層 ${SIGNS[c.level2.sign]}，${c.level2.start} 到 ${c.level2.end}，${zrLabel(c.level2)}。` + (pick(`releasing.${zrKey(c.level2)}`, mode) ?? ""),
      ]),
    }];
  });
}

function addYear(on: string) {
  return `${Number(on.slice(0, 4)) + 1}${on.slice(4)}`;
}

/** 未來 12 個月內，第 2 層開始的新時期 */
export function upcomingPeriods(chart: Analysis) {
  const from = chart.timing.on;
  const to = addYear(from);
  const out: { lot: "spirit" | "fortune"; period: Period }[] = [];
  for (const lot of ["spirit", "fortune"] as const) {
    for (const p1 of chart.timing.releasing[lot].periods) {
      for (const p2 of p1.sub ?? []) {
        if (p2.start > from && p2.start <= to) out.push({ lot, period: p2 });
      }
    }
  }
  return out.sort((a, b) => a.period.start.localeCompare(b.period.start));
}

function year(chart: Analysis, mode: Mode): Block[] {
  const pf = chart.timing.profection;
  const upcoming = upcomingPeriods(chart);
  const blocks: Block[] = [
    {
      title: `${pf.age} 歲這一年：小限第 ${pf.house} 宮・${SIGNS[pf.sign]}`,
      paras: keep([
        pick(`profection.house.${pf.house}`, mode),
        mode === "pro"
          ? `年主星${PLANETS[pf.lord_of_year]}，本命落第 ${pf.lord_house} 宮${score(pf.lord_total_score)}。`
          : `今年的「當家行星」是${PLANETS[pf.lord_of_year]}。`,
        pick(`profection.lord.${pf.lord_of_year}`, mode),
        pick(`profection.lord.house.${pf.lord_house}`, mode),
        pf.planets_in_sign.length > 0 &&
          (mode === "pro"
            ? `小限星座內有本命${pf.planets_in_sign.map((p) => PLANETS[p]).join("、")}，今年會被啟動。`
            : `今年也會特別感受到${pf.planets_in_sign.map((p) => PLANETS[p]).join("、")}的主題。`),
      ]),
    },
  ];
  blocks.push({
    title: "未來 12 個月的時期轉換",
    paras: upcoming.length
      ? upcoming.map(({ lot, period: p }) =>
          `${p.start} 起：${lot === "spirit" ? (mode === "pro" ? "精神點" : "事業與志向") : (mode === "pro" ? "幸運點" : "身體與生活")}${mode === "pro" ? "第 2 層" : "的節奏"}進入${SIGNS[p.sign]}，${zrLabel(p)}。` +
          (p.loosing_of_bond || p.fortune_angle ? (pick(`releasing.${zrKey(p)}`, mode) ?? "") : ""))
      : [mode === "pro" ? "未來 12 個月內第 2 層沒有轉換。" : "未來一年的節奏大致延續目前的狀態。"],
  });
  const tr = chart.timing.transits;
  if (tr) {
    const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
    blocks.push({
      title: "每個月的重點（月小限）",
      paras: tr.months.map((m) => mode === "pro"
        ? `${m.start} 起：月小限第 ${m.house} 宮${SIGNS[m.sign]}（${monthTheme(m.house)}），月主星${PLANETS[m.lord]}在本命第 ${m.lord_house} 宮。`
        : `${md(m.start)}–${md(m.end)}：${monthTheme(m.house)}。`),
    });
    const evs = majorEvents(chart);
    blocks.push({
      title: "未來 12 個月的重點行運",
      paras: evs.length ? evs.map((e) => `${e.date}　${eventTitle(e)}。${usable(rule(eventRuleId(e))?.status ?? "draft") ? eventText(e, mode) : ""}`) : ["這段期間沒有特別重要的行運。"],
    });
  }
  return blocks;
}

function chapterBlocks(key: string, chart: Analysis, state: ReportState): Block[] {
  reviewedOnly = !!state.reviewedOnly;
  switch (key) {
    case "foundation": return foundation(chart, state.mode);
    case "gifts": return gifts(chart, state.mode);
    case "body_mind": return bodyMind(chart, state.mode);
    case "topics": return topics(chart, state.mode, state.topics);
    case "stages": return stages(chart, state.mode);
    case "year": return year(chart, state.mode);
    case "closing": return state.closing.trim() ? parseText(state.closing) : [];
    default: return [];
  }
}

export function buildChapter(key: string, chart: Analysis, state: ReportState): Block[] {
  // 只用已審條目時，段落全被拿掉的小節不顯示
  return chapterBlocks(key, chart, state).filter((b) => b.paras.length > 0);
}

// ── 純文字 ⇄ 段落：小標題以「## 」開頭，段落以空行分隔 ──

export function blocksToText(blocks: Block[]) {
  return blocks.map((b) => [b.title ? `## ${b.title}` : null, ...b.paras].filter(Boolean).join("\n\n")).join("\n\n");
}

export function parseText(text: string): Block[] {
  const blocks: Block[] = [];
  let cur: Block = { paras: [] };
  let para: string[] = [];
  const endPara = () => {
    if (para.length) cur.paras.push(para.join("\n"));
    para = [];
  };
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      endPara();
      if (cur.title || cur.paras.length) blocks.push(cur);
      cur = { title: line.slice(3).trim(), paras: [] };
    } else if (!line) endPara();
    else para.push(line);
  }
  endPara();
  if (cur.title || cur.paras.length) blocks.push(cur);
  return blocks;
}
