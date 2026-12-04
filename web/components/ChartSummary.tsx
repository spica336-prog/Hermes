"use client";

import type { Analysis } from "@/lib/api";
import { PLANETS, SIGNS, SIGN_GLYPHS, elementOf, formatPos } from "@/lib/labels";

function Chip({ label, sign, text }: { label: string; sign?: number; text: string }) {
  return (
    <span className="summary-chip">
      <span className="muted">{label}</span>
      {sign != null && <span className="glyph" style={{ color: `var(--${elementOf(sign)})` }}>{SIGN_GLYPHS[sign]}</span>}
      <strong>{text}</strong>
    </span>
  );
}

export function ChartSummary({ chart }: { chart: Analysis }) {
  const pf = chart.timing.profection;
  return (
    <div className="summary">
      <Chip label="陣營" text={chart.is_day ? "日間盤" : "夜間盤"} />
      <Chip label="上升" sign={chart.ascendant.sign} text={formatPos(chart.ascendant.longitude)} />
      <Chip label="太陽" sign={chart.points.sun.sign} text={SIGNS[chart.points.sun.sign]} />
      <Chip label="月亮" sign={chart.points.moon.sign} text={SIGNS[chart.points.moon.sign]} />
      <Chip label="幸運點" sign={chart.lots.fortune.sign} text={`第 ${chart.lots.fortune.house} 宮`} />
      <Chip label="精神點" sign={chart.lots.spirit.sign} text={`第 ${chart.lots.spirit.house} 宮`} />
      <Chip label={`${pf.age} 歲年主星`} text={PLANETS[pf.lord_of_year]} />
    </div>
  );
}
