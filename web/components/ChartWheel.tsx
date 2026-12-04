"use client";

import { useState } from "react";
import type { Analysis } from "@/lib/api";
import { ALL_PLANETS, ASPECTS, CLASSICAL, LOTS, PLANET_GLYPHS, PLANETS, SIGN_GLYPHS, SIGNS, elementOf, formatPos } from "@/lib/labels";

export type WheelStyle = "sign" | "degree";

// 版面：外圈星座帶 → 度數刻度 → 宮位數字 → 行星區 → 赫密斯點 → 相位圈
const PAD = 34; // 外圍留給 ASC、MC 等標籤
const SIZE = 520;
const C = SIZE / 2;
const R_OUT = 250;
const R_SIGN_IN = 216;
const R_HOUSE_IN = 196;
const R_GLYPH = 172;
const R_DEG = 145;
const R_LOT = 121;
const R_ASPECT = 108;

const ASPECT_STYLE: Record<string, { color: string; dash?: string }> = {
  sextile: { color: "var(--water)" },
  trine: { color: "var(--good)" },
  square: { color: "var(--bad)" },
  opposition: { color: "var(--bad)", dash: "6 3" },
};

/** 把太近的標籤推開，保持最小角距（處理 0°／360° 交界） */
function spread(items: { key: string; angle: number }[], minGap: number) {
  if (!items.length) return [];
  const sorted = [...items].sort((a, b) => a.angle - b.angle);
  // 從最大空隙之後開始排，避免在 0° 處斷開一群
  let start = 0;
  let best = -1;
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[(i + 1) % sorted.length].angle + (i + 1 === sorted.length ? 360 : 0);
    const gap = next - sorted[i].angle;
    if (gap > best) {
      best = gap;
      start = (i + 1) % sorted.length;
    }
  }
  const ring = [...sorted.slice(start), ...sorted.slice(0, start)].map((it, i, arr) => ({
    ...it,
    base: it.angle + (i > 0 && it.angle < arr[0].angle ? 360 : 0),
  }));
  const shown = ring.map((r) => r.base);
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    for (let i = 1; i < shown.length; i++) {
      const gap = shown[i] - shown[i - 1];
      if (gap < minGap) {
        const push = (minGap - gap) / 2;
        shown[i - 1] -= push;
        shown[i] += push;
        moved = true;
      }
    }
    if (!moved) break;
  }
  return ring.map((r, i) => ({ key: r.key, angle: r.angle, shown: shown[i] }));
}

function degMin(lon: number) {
  const within = ((lon % 30) + 30) % 30;
  let d = Math.floor(within);
  let m = Math.round((within - d) * 60);
  if (m === 60) {
    d += 1;
    m = 0;
  }
  return { d, m: String(m).padStart(2, "0") };
}

export function ChartWheel({
  chart, style, highlightHouses = [], highlightLots = [],
}: {
  chart: Analysis;
  style: WheelStyle;
  highlightHouses?: number[];
  highlightLots?: string[];
}) {
  const [hover, setHover] = useState<string | null>(null);
  const ascSign = chart.ascendant.sign;
  // A：上升星座的起點在左邊地平線；B：上升度數在左邊
  const zero = style === "sign" ? ascSign * 30 : chart.ascendant.longitude;
  const xy = (lon: number, r: number) => {
    const a = ((180 + lon - zero) * Math.PI) / 180;
    return [C + r * Math.cos(a), C - r * Math.sin(a)] as const;
  };
  const sector = (lon1: number, lon2: number, r1: number, r2: number) => {
    const [x1, y1] = xy(lon1, r2);
    const [x2, y2] = xy(lon2, r2);
    const [x3, y3] = xy(lon2, r1);
    const [x4, y4] = xy(lon1, r1);
    return `M${x1},${y1} A${r2},${r2} 0 0 0 ${x2},${y2} L${x3},${y3} A${r1},${r1} 0 0 1 ${x4},${y4} Z`;
  };
  const line = (lon: number, r1: number, r2: number) => {
    const [x1, y1] = xy(lon, r1);
    const [x2, y2] = xy(lon, r2);
    return { x1, y1, x2, y2 };
  };

  const bodies = [...ALL_PLANETS, "node"].filter((p) => chart.points[p]);
  const southNode = (chart.points.node.longitude + 180) % 360;
  const placedBodies = spread(
    [...bodies.map((p) => ({ key: p, angle: chart.points[p].longitude })), { key: "south_node", angle: southNode }],
    10.5,
  );
  const lotKeys = Object.keys(LOTS).filter((k) => chart.lots[k]);
  const placedLots = spread(lotKeys.map((k) => ({ key: k, angle: chart.lots[k].longitude })), 7);

  const pairs = Object.entries(chart.relations.pairs).flatMap(([key, pair]) => {
    const [a, b] = key.split("-");
    if (!pair.witnessing || pair.aspect === "conjunction") return [];
    if (!CLASSICAL.includes(a) || !CLASSICAL.includes(b)) return [];
    return [{ key, a, b, pair }];
  });

  const dim = (keys: string[]) => (hover && !keys.includes(hover) ? 0.15 : 1);

  return (
    <svg viewBox={`${-PAD} ${-PAD} ${SIZE + PAD * 2} ${SIZE + PAD * 2}`} className="wheel" role="img"
      aria-label={`整宮制星盤，上升${formatPos(chart.ascendant.longitude)}`} onMouseLeave={() => setHover(null)}>
      {/* 星座帶與宮位 */}
      {SIGNS.map((_, s) => {
        const house = ((s - ascSign + 12) % 12) + 1;
        const hl = highlightHouses.includes(house);
        const [gx, gy] = xy(s * 30 + 15, (R_OUT + R_SIGN_IN) / 2);
        const [hx, hy] = xy(s * 30 + 15, (R_SIGN_IN + R_HOUSE_IN) / 2 - 1);
        const el = elementOf(s);
        return (
          <g key={s}>
            <path d={sector(s * 30, s * 30 + 30, R_SIGN_IN, R_OUT)} fill={`var(--${el})`} fillOpacity={0.1} stroke="var(--line)" />
            <path d={sector(s * 30, s * 30 + 30, R_ASPECT, R_SIGN_IN)}
              fill={hl ? "var(--accent-soft)" : house % 2 ? "var(--surface)" : "var(--wheel-alt)"} stroke="var(--line)" />
            <text x={gx} y={gy} textAnchor="middle" dominantBaseline="central" fontSize={19} fill={`var(--${el})`}
              className="glyph">{SIGN_GLYPHS[s]}</text>
            <text x={hx} y={hy} textAnchor="middle" dominantBaseline="central" fontSize={10.5}
              fill={hl ? "var(--accent)" : "var(--muted)"} fontWeight={hl ? 700 : 500}>{house}</text>
          </g>
        );
      })}
      {/* 度數刻度：每 1°、5°、10° */}
      {Array.from({ length: 360 }, (_, d) => {
        const len = d % 10 === 0 ? 7 : d % 5 === 0 ? 4.5 : 2.5;
        return <line key={d} {...line(d, R_SIGN_IN, R_SIGN_IN - len)} stroke="var(--ink)" strokeWidth={d % 10 === 0 ? 0.9 : 0.6} opacity={d % 5 === 0 ? 0.55 : 0.35} />;
      })}
      <circle cx={C} cy={C} r={R_OUT} fill="none" stroke="var(--ink)" strokeOpacity={0.5} />
      <circle cx={C} cy={C} r={R_SIGN_IN} fill="none" stroke="var(--ink)" strokeOpacity={0.35} />
      <circle cx={C} cy={C} r={R_ASPECT} fill="var(--surface)" stroke="var(--ink)" strokeOpacity={0.35} />

      {/* 相位線 */}
      {pairs.map(({ key, a, b, pair }) => {
        const st = ASPECT_STYLE[pair.aspect];
        const [x1, y1] = xy(chart.points[a].longitude, R_ASPECT);
        const [x2, y2] = xy(chart.points[b].longitude, R_ASPECT);
        const op = (pair.tight ? 0.95 : 0.5) * dim([a, b]);
        return (
          <g key={key} opacity={op}>
            <title>{`${PLANETS[a]}${ASPECTS[pair.aspect]}${PLANETS[b]}，相距 ${pair.orb?.toFixed(1)}°${pair.tight ? "（緊密）" : ""}`}</title>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={st.color} strokeWidth={pair.tight ? 1.8 : 1}
              strokeDasharray={pair.tight ? st.dash : "2 3"} />
          </g>
        );
      })}

      {/* 軸線 ASC–DSC、MC–IC */}
      {[
        ["ASC", chart.ascendant.longitude, true], ["DSC", chart.ascendant.longitude + 180, false],
        ["MC", chart.midheaven.longitude, true], ["IC", chart.midheaven.longitude + 180, false],
      ].map(([label, lon, main]) => {
        const l = lon as number;
        const { d, m } = degMin(l);
        const [tx, ty] = xy(l, R_OUT + 18);
        return (
          <g key={label as string}>
            <line {...line(l, R_ASPECT, R_OUT + 6)} stroke="var(--ink)" strokeWidth={main ? 1.6 : 0.8} />
            <text x={tx} y={ty - 5} textAnchor="middle" fontSize={11} fontWeight={700} fill="var(--ink)">{label as string}</text>
            {main && <text x={tx} y={ty + 8} textAnchor="middle" fontSize={9} fill="var(--muted)">{`${d}°${m}′`}</text>}
          </g>
        );
      })}

      {/* 行星 */}
      {placedBodies.map(({ key, angle: lon, shown }) => {
        const isSouth = key === "south_node";
        const name = isSouth ? "node" : key;
        const p = chart.points[name];
        const classical = CLASSICAL.includes(key);
        const color = classical ? "var(--ink)" : "var(--muted)";
        const [gx, gy] = xy(shown, R_GLYPH);
        const [dx, dy] = xy(shown, R_DEG);
        const { d, m } = degMin(lon);
        const retro = !isSouth && name !== "node" && (p.speed ?? 0) < 0;
        const label = isSouth ? "南交點" : PLANETS[key];
        return (
          <g key={key} opacity={dim([key])} onMouseEnter={() => setHover(key)} style={{ cursor: "default" }}>
            <title>{`${label} ${formatPos(lon)}${retro ? " 逆行" : ""}・第 ${p.house} 宮`}</title>
            <line {...line(lon, R_HOUSE_IN, R_HOUSE_IN - 6)} stroke={color} strokeWidth={1.4} />
            {Math.abs(shown - lon) > 0.5 && (
              <line x1={xy(lon, R_HOUSE_IN - 6)[0]} y1={xy(lon, R_HOUSE_IN - 6)[1]}
                x2={xy(shown, R_GLYPH + 12)[0]} y2={xy(shown, R_GLYPH + 12)[1]} stroke="var(--line)" strokeWidth={0.8} />
            )}
            <text x={gx} y={gy} textAnchor="middle" dominantBaseline="central" fontSize={classical ? 21 : 17}
              fill={color} fontWeight={hover === key ? 700 : 400} className="glyph">
              {isSouth ? "☋" : PLANET_GLYPHS[key]}
            </text>
            <text x={dx} y={dy - 5.5} textAnchor="middle" dominantBaseline="central" fontSize={10} fill={color}
              style={{ fontVariantNumeric: "tabular-nums" }}>{`${d}°`}</text>
            <text x={dx} y={dy + 5.5} textAnchor="middle" dominantBaseline="central" fontSize={8.5} fill="var(--muted)"
              style={{ fontVariantNumeric: "tabular-nums" }}>
              {`${m}′`}{retro && <tspan fill="var(--bad)">℞</tspan>}
            </text>
          </g>
        );
      })}

      {/* 赫密斯點 */}
      {placedLots.map(({ key, angle: lon, shown }) => {
        const hl = highlightLots.includes(key);
        const [tx, ty] = xy(shown, R_LOT);
        return (
          <g key={key}>
            <title>{`${LOTS[key]} ${formatPos(lon)}・第 ${chart.lots[key].house} 宮`}</title>
            <line {...line(lon, R_ASPECT, R_ASPECT + 5)} stroke={hl ? "var(--accent)" : "var(--muted)"} />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" fontSize={key === "fortune" ? 13 : 10.5}
              fill={hl ? "var(--accent)" : "var(--muted)"} fontWeight={hl ? 700 : 400}>
              {key === "fortune" ? "⊗" : LOTS[key].slice(0, 1)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
