"use client";

import { useState } from "react";
import type { Analysis, TransitEvent } from "@/lib/api";
import { PLANET_GLYPHS, PLANETS, SIGNS } from "@/lib/labels";
import { EVENT_TYPES, eventText, eventTitle, majorEvents, monthTheme } from "@/lib/transit-text";
import { ReadingMode } from "@/components/WorkbenchTabs";

const TYPE_CLASS: Record<TransitEvent["type"], string> = { ingress: "", station: "", aspect: "", eclipse: "bad" };
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

function tone(e: TransitEvent) {
  if (e.type === "aspect") {
    if (e.planet === "jupiter" || e.aspect === "trine" || e.aspect === "sextile") return "good";
    return "bad";
  }
  if (e.type === "ingress") return e.planet === "jupiter" ? "good" : "";
  if (e.type === "eclipse") return "bad";
  return "";
}

/** 未來 12 個月的行運清單：目前位置、月小限、依月份排列的事件。 */
export function TransitsTab({ chart }: { chart: Analysis }) {
  const tr = chart.timing.transits;
  const [mode, setMode] = useState<"pro" | "client">("pro");
  const [types, setTypes] = useState<TransitEvent["type"][]>(["ingress", "station", "aspect", "eclipse"]);
  const [majorOnly, setMajorOnly] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  if (!tr) return <p className="muted">這個版本的後端還沒有行運資料。</p>;

  const major = new Set(majorEvents(chart));
  const events = tr.events.filter((e) => types.includes(e.type) && (!majorOnly || major.has(e)));
  const byMonth = new Map<string, TransitEvent[]>();
  for (const e of events) {
    const k = e.date.slice(0, 7);
    byMonth.set(k, [...(byMonth.get(k) ?? []), e]);
  }
  const toggle = (t: TransitEvent["type"]) => setTypes((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]));

  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <p className="muted small" style={{ margin: 0 }}>
          {tr.from} 到 {tr.to}・日期以 {tr.timezone} 計・整宮制宮位以本命上升起算。解讀文字是 Claude 起草的草稿。
        </p>
        <span className="spacer" />
        <ReadingMode mode={mode} setMode={setMode} />
      </div>

      <h3>{tr.from} 的行星位置</h3>
      <div className="summary">
        {tr.positions.map((p) => (
          <span key={p.planet} className="summary-chip">
            <span className="glyph">{PLANET_GLYPHS[p.planet]}</span>{PLANETS[p.planet]}
            <strong>{SIGNS[p.sign]} {Math.floor(p.degree)}°{p.retrograde ? " ℞" : ""}</strong>
            <span className="muted">第 {p.house} 宮</span>
          </span>
        ))}
      </div>

      <h3>月小限</h3>
      <p className="muted small">本年小限星座從生日起每個月往下一個星座，該月的星座主星是「月主星」。</p>
      <div className="table-wrap">
        <table>
          <thead><tr><th>期間</th><th>月小限</th><th>主題</th><th>月主星</th></tr></thead>
          <tbody>
            {tr.months.map((m) => {
              const now = m.start <= tr.from && tr.from < m.end;
              return (
                <tr key={m.start} className={now ? "now" : ""}>
                  <td className="nowrap">{md(m.start)} – {md(m.end)}</td>
                  <td>{SIGNS[m.sign]}・第 {m.house} 宮</td>
                  <td>{monthTheme(m.house)}</td>
                  <td>{PLANETS[m.lord]}（本命第 {m.lord_house} 宮）</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="row" style={{ margin: "18px 0 8px" }}>
        <h3 style={{ margin: 0 }}>行運事件</h3>
        <span className="spacer" />
        <div className="topics">
          {(Object.keys(EVENT_TYPES) as TransitEvent["type"][]).map((t) => (
            <button key={t} className={types.includes(t) ? "active" : ""} onClick={() => toggle(t)}>{EVENT_TYPES[t]}</button>
          ))}
          <button className={majorOnly ? "active" : ""} onClick={() => setMajorOnly((v) => !v)} title="只留土木換星座與相位、日月食、水金火逆行">只看重點</button>
        </div>
      </div>
      <p className="muted small">土星、木星與本命行星、上升、天頂、幸運點、精神點的五種相位；火星只列合與對沖。按一列展開解讀。</p>
      {events.length === 0 && <p className="muted">沒有符合條件的事件。</p>}
      {[...byMonth.entries()].map(([month, es]) => (
        <div key={month} className="transit-month">
          <div className="transit-month-head">{month.slice(0, 4)} 年 {Number(month.slice(5))} 月</div>
          {es.map((e) => {
            const key = `${e.utc}-${e.type}-${e.planet}-${e.target ?? ""}-${e.aspect ?? ""}`;
            const isOpen = open === key;
            return (
              <div key={key} className={`transit-row ${isOpen ? "open" : ""}`}>
                <button className="transit-line" onClick={() => setOpen(isOpen ? null : key)} aria-expanded={isOpen}>
                  <span className="transit-date">{md(e.date)}</span>
                  <span className={`tag ${tone(e) || TYPE_CLASS[e.type]}`}>{EVENT_TYPES[e.type]}</span>
                  <span className="glyph">{PLANET_GLYPHS[e.planet]}</span>
                  <span className="transit-title">{eventTitle(e)}</span>
                </button>
                {isOpen && <p className="transit-text">{eventText(e, mode)}</p>}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
