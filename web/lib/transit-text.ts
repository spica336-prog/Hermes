// 行運事件 → 標題與解讀文字（工作台「行運」分頁與客戶報告共用）。

import type { Analysis, TransitEvent } from "./api";
import { fillVars, rule, TARGET_THEME } from "./interpretations";
import { ASPECTS, LOTS, PLANETS, SIGNS } from "./labels";
import { HOUSE_THEME } from "./readings/transits";

export const TARGET_NAMES: Record<string, string> = { ...PLANETS, ascendant: "上升點", midheaven: "天頂", fortune: LOTS.fortune, spirit: LOTS.spirit };
export const EVENT_TYPES: Record<TransitEvent["type"], string> = { ingress: "換星座", station: "停滯", aspect: "相位", eclipse: "日月食" };

const deg = (lon: number) => `${Math.floor(lon % 30)}°`;

export function eventTitle(e: TransitEvent) {
  const P = PLANETS[e.planet];
  switch (e.type) {
    case "ingress":
      return `${P}${e.retrograde ? "逆行退回" : "進入"}${SIGNS[e.sign]}（第 ${e.house} 宮）`;
    case "station":
      return `${P}在${SIGNS[e.sign]} ${deg(e.longitude)} 停滯轉${e.direction === "retrograde" ? "逆行" : "順行"}（第 ${e.house} 宮）`;
    case "aspect":
      return `${P}${e.aspect === "conjunction" ? "合" : ASPECTS[e.aspect!]}本命${TARGET_NAMES[e.target!]}${e.retrograde ? "（逆行中）" : ""}`;
    case "eclipse":
      return `${e.kind === "solar" ? "日食" : "月食"}・${SIGNS[e.sign]} ${deg(e.longitude)}（第 ${e.house} 宮）` +
        (e.near?.length ? `，貼近本命${e.near.map((k) => TARGET_NAMES[k]).join("、")}` : "");
  }
}

export function eventRuleId(e: TransitEvent) {
  switch (e.type) {
    case "ingress": return `transit.${e.planet}.ingress.${e.house}`;
    case "station": return `transit.${e.planet}.station.${e.direction}`;
    case "aspect": return `transit.${e.planet}.${e.aspect}`;
    case "eclipse": return `transit.eclipse.${e.kind}`;
  }
}

export function eventText(e: TransitEvent, mode: "pro" | "client") {
  const r = rule(eventRuleId(e));
  if (!r) return "";
  const vars: Record<string, string | number> = e.type === "aspect"
    ? { t: TARGET_NAMES[e.target!], m: TARGET_THEME[e.target!] }
    : { h: e.house, m: HOUSE_THEME[e.house - 1] };
  let text = fillVars(mode === "pro" ? r.pro : r.client, vars);
  if (e.type === "eclipse" && e.near?.length) {
    const names = e.near.map((k) => TARGET_NAMES[k]).join("、");
    text += mode === "pro"
      ? `食點在本命${names} 5° 以內，該點的主題（${e.near.map((k) => TARGET_THEME[k]).join("；")}）會被強烈觸發。`
      : `這次食相正好碰到你盤上的${names}，${e.near.map((k) => `「${TARGET_THEME[k]}」`).join("和")}方面特別值得留意。`;
  }
  return text;
}

/** 客戶報告用：只留下較重要的事件（土木換星座與相位、日月食、水金火逆行） */
export function majorEvents(chart: Analysis) {
  return (chart.timing.transits?.events ?? []).filter((e) =>
    (e.type === "ingress" && e.planet !== "mars") ||
    (e.type === "aspect" && e.planet !== "mars") ||
    e.type === "eclipse" ||
    (e.type === "station" && e.direction === "retrograde" && ["mercury", "venus", "mars"].includes(e.planet)));
}

export function monthTheme(house: number) {
  return HOUSE_THEME[house - 1];
}
