"use client";

import type { Analysis } from "@/lib/api";
import { ALL_PLANETS, CLASSICAL, LOTS, PLANET_GLYPHS, PLANETS, SIGN_GLYPHS, SIGNS, elementOf, formatPos } from "@/lib/labels";

export type WheelStyle = "sign" | "degree";

const SIZE = 440;
const C = SIZE / 2;
const R_OUT = 212;
const R_SIGN = 180;
const R_HOUSE = 158;
const R_PLANET = 128;
const R_ASPECT = 98;

const ASPECT_COLORS: Record<string, string> = {
  conjunction: "var(--muted)", sextile: "var(--water)", trine: "var(--good)",
  square: "var(--bad)", opposition: "var(--bad)",
};

function spread(items: { key: string; angle: number }[], minGap: number) {
  const sorted = [...items].sort((a, b) => a.angle - b.angle).map((i) => ({ ...i, shown: i.angle }));
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 1; i < sorted.length; i++) {
      const gap = sorted[i].shown - sorted[i - 1].shown;
      if (gap < minGap) {
        const push = (minGap - gap) / 2;
        sorted[i - 1].shown -= push;
        sorted[i].shown += push;
      }
    }
  }
  return sorted;
}

export function ChartWheel({
  chart, style, highlightHouses = [], highlightLots = [],
}: {
  chart: Analysis;
  style: WheelStyle;
  highlightHouses?: number[];
  highlightLots?: string[];
}) {
  const ascSign = chart.ascendant.sign;
  // 「sign」：上升星座的起點放在左邊地平線；「degree」：上升度數放在左邊
  const zero = style === "sign" ? ascSign * 30 : chart.ascendant.longitude;
  const angle = (lon: number) => 180 + (lon - zero);
  const xy = (lon: number, r: number) => {
    const a = (angle(lon) * Math.PI) / 180;
    return [C + r * Math.cos(a), C - r * Math.sin(a)] as const;
  };
  const sector = (lon1: number, lon2: number, r1: number, r2: number) => {
    const [x1, y1] = xy(lon1, r2);
    const [x2, y2] = xy(lon2, r2);
    const [x3, y3] = xy(lon2, r1);
    const [x4, y4] = xy(lon1, r1);
    return `M${x1},${y1} A${r2},${r2} 0 0 0 ${x2},${y2} L${x3},${y3} A${r1},${r1} 0 0 1 ${x4},${y4} Z`;
  };

  const bodies = ALL_PLANETS.filter((p) => chart.points[p]);
  const lotKeys = Object.keys(LOTS).filter((k) => chart.lots[k]);
  // 行星與赫密斯點分兩圈，各自錯開避免重疊
  const placed = [
    ...spread([...bodies, "node"].filter((p) => chart.points[p]).map((p) => ({ key: p, angle: chart.points[p].longitude })), 10),
    ...spread(lotKeys.map((k) => ({ key: `lot:${k}`, angle: chart.lots[k].longitude })), 8),
  ];

  const aspectLines = Object.entries(chart.relations.pairs).flatMap(([key, pair]) => {
    const [a, b] = key.split("-");
    if (!pair.witnessing || pair.aspect === "conjunction") return [];
    if (!CLASSICAL.includes(a) || !CLASSICAL.includes(b)) return [];
    const [x1, y1] = xy(chart.points[a].longitude, R_ASPECT);
    const [x2, y2] = xy(chart.points[b].longitude, R_ASPECT);
    return [
      <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke={ASPECT_COLORS[pair.aspect]}
        strokeWidth={pair.tight ? 1.6 : 0.8} opacity={pair.tight ? 0.9 : 0.45}
        strokeDasharray={pair.tight ? undefined : "3 3"} />,
    ];
  });

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="wheel" role="img" aria-label="整宮制星盤">
      <circle cx={C} cy={C} r={R_OUT} fill="var(--surface)" stroke="var(--line)" />
      {SIGNS.map((_, s) => {
        const house = ((s - ascSign + 12) % 12) + 1;
        const hl = highlightHouses.includes(house);
        const [gx, gy] = xy(s * 30 + 15, (R_OUT + R_SIGN) / 2);
        const [hx, hy] = xy(s * 30 + 15, (R_SIGN + R_HOUSE) / 2);
        return (
          <g key={s}>
            <path d={sector(s * 30, s * 30 + 30, R_HOUSE, R_OUT)}
              fill={hl ? "var(--accent-soft)" : "transparent"} stroke="var(--line)" />
            <text x={gx} y={gy} textAnchor="middle" dominantBaseline="central" fontSize={18}
              fill={`var(--${elementOf(s)})`}>{SIGN_GLYPHS[s]}</text>
            <text x={hx} y={hy} textAnchor="middle" dominantBaseline="central" fontSize={11}
              fill={hl ? "var(--accent)" : "var(--muted)"} fontWeight={hl ? 700 : 400}>{house}</text>
          </g>
        );
      })}
      <circle cx={C} cy={C} r={R_HOUSE} fill="none" stroke="var(--line)" />
      <circle cx={C} cy={C} r={R_ASPECT} fill="none" stroke="var(--line)" />
      {aspectLines}
      {[
        ["ASC", chart.ascendant.longitude],
        ["MC", chart.midheaven.longitude],
      ].map(([label, lon]) => {
        const [x1, y1] = xy(lon as number, R_ASPECT);
        const [x2, y2] = xy(lon as number, R_OUT + 4);
        const [tx, ty] = xy(lon as number, R_OUT - 8);
        return (
          <g key={label as string}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" strokeWidth={1.4} />
            <text x={tx} y={ty} fontSize={10} fontWeight={700} fill="var(--ink)" textAnchor="middle"
              dominantBaseline="central" stroke="var(--surface)" strokeWidth={3} paintOrder="stroke">
              {label as string}
            </text>
          </g>
        );
      })}
      {placed.map(({ key, angle: lon, shown }) => {
        const isLot = key.startsWith("lot:");
        const name = isLot ? key.slice(4) : key;
        const [tx, ty] = xy(shown, isLot ? R_ASPECT + 12 : R_PLANET);
        const [mx, my] = xy(lon, R_HOUSE);
        const [mx2, my2] = xy(lon, R_HOUSE - 6);
        const outer = !isLot && !CLASSICAL.includes(name) && name !== "node";
        const lotHl = isLot && highlightLots.includes(name);
        const title = isLot ? `${LOTS[name]} ${formatPos(lon)}` : `${PLANETS[name]} ${formatPos(lon)}`;
        return (
          <g key={key}>
            <title>{title}</title>
            <line x1={mx} y1={my} x2={mx2} y2={my2} stroke="var(--ink)" />
            {isLot ? (
              <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize={11}
                fill={lotHl ? "var(--accent)" : "var(--muted)"} fontWeight={lotHl ? 700 : 400}>
                {name === "fortune" ? "⊗" : LOTS[name].slice(0, 1)}
              </text>
            ) : (
              <>
                <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize={20}
                  fill={outer ? "var(--muted)" : "var(--ink)"}>{PLANET_GLYPHS[name]}</text>
                <text x={tx} y={ty + 15} textAnchor="middle" fontSize={9} fill="var(--muted)">
                  {Math.floor(chart.points[name].degree)}°
                  {name !== "node" && (chart.points[name].speed ?? 0) < 0 ? "℞" : ""}
                </text>
              </>
            )}
          </g>
        );
      })}
    </svg>
  );
}
