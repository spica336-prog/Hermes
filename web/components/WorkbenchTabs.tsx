"use client";

import { useState } from "react";
import type { Analysis, Pair, Period, Releasing } from "@/lib/api";
import {
  ALL_PLANETS, ASPECTS, OVERCOMING, CLASSICAL, HOUSE_TOPICS, LOTS, LOT_THEMES, PLANETS, PLANET_GLYPHS, RELATIONS,
  SIGNS, SIGN_RULERS, TOPICS, formatPos, scoreLabel,
} from "@/lib/labels";
import { RULES, conditionRules, fill, rule, rulerModifier } from "@/lib/interpretations";

// ── 共用 ──────────────────────────────────────────────────

function Score({ value }: { value: number | null | undefined }) {
  if (value == null) return <span className="muted">—</span>;
  return <span className={value > 0 ? "pos" : value < 0 ? "neg" : ""}>{value > 0 ? `+${value}` : value}</span>;
}

function pairOf(chart: Analysis, a: string, b: string): Pair | undefined {
  return chart.relations.pairs[`${a}-${b}`] ?? chart.relations.pairs[`${b}-${a}`];
}

function houseSign(chart: Analysis, house: number) {
  return (chart.ascendant.sign + house - 1) % 12;
}

function planetsInHouse(chart: Analysis, house: number) {
  return ALL_PLANETS.filter((p) => chart.points[p]?.house === house);
}

function planetTags(chart: Analysis, p: string) {
  const d = chart.dignities[p];
  if (!d) return null;
  const e = d.essential;
  const tags: [string, "good" | "bad" | ""][] = [];
  for (const k of ["domicile", "exaltation", "triplicity", "term", "face"]) if (e[k] === true) tags.push([scoreLabel(k), "good"]);
  for (const k of ["detriment", "fall", "peregrine"]) if (e[k] === true) tags.push([scoreLabel(k), "bad"]);
  if (d.retrograde) tags.push(["逆行", "bad"]);
  if (d.under_beams) tags.push(["光束下", "bad"]);
  if (d.in_sect) tags.push(["本陣營", "good"]);
  if (d.malefic_contrary_to_sect) tags.push(["異陣營凶星", "bad"]);
  if (d.received_by_domicile_lord) tags.push(["被接納", "good"]);
  if (d.afflicted_by_contrary_malefic) tags.push(["受異陣營凶星壓制", "bad"]);
  if (d.aversion_to_ascendant) tags.push(["不見上升", ""]);
  return tags.map(([t, kind]) => <span key={t} className={`tag ${kind}`}>{t}</span>);
}

// ── 總覽 ──────────────────────────────────────────────────

export function OverviewTab({ chart, topic }: { chart: Analysis; topic: string | null }) {
  const t = topic ? TOPICS[topic] : null;
  return (
    <>
      {t && (
        <div className="card" style={{ marginBottom: 16 }}>
          <h3 style={{ marginTop: 0 }}>主題：{t.label}</h3>
          <table>
            <thead><tr><th>宮位</th><th>星座</th><th>宮內行星</th><th>宮主星</th><th>宮主落宮</th><th className="num">宮主分數</th></tr></thead>
            <tbody>
              {t.houses.map((h) => {
                const sign = houseSign(chart, h);
                const ruler = SIGN_RULERS[sign];
                return (
                  <tr key={h}>
                    <td>第 {h} 宮 <span className="muted small">{HOUSE_TOPICS[h]}</span></td>
                    <td>{SIGNS[sign]}</td>
                    <td>{planetsInHouse(chart, h).map((p) => PLANETS[p]).join("、") || <span className="muted">—</span>}</td>
                    <td>{PLANETS[ruler]}</td>
                    <td>第 {chart.points[ruler].house} 宮</td>
                    <td className="num"><Score value={chart.dignities[ruler]?.total_score} /></td>
                  </tr>
                );
              })}
              {t.lots.map((k) => {
                const lot = chart.lots[k];
                return (
                  <tr key={k}>
                    <td>{LOTS[k]} <span className="muted small">{LOT_THEMES[k]}</span></td>
                    <td>{formatPos(lot.longitude)}（第 {lot.house} 宮）</td>
                    <td>{planetsInHouse(chart, lot.house).map((p) => PLANETS[p]).join("、") || <span className="muted">—</span>}</td>
                    <td>{PLANETS[lot.ruler]}</td>
                    <td>第 {lot.ruler_house} 宮</td>
                    <td className="num"><Score value={lot.ruler_total_score} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <table>
        <thead><tr><th>行星</th><th>位置</th><th>宮</th><th className="num">分數</th><th>狀態</th></tr></thead>
        <tbody>
          {[...ALL_PLANETS, "node"].map((p) => {
            const pt = chart.points[p];
            if (!pt) return null;
            const hl = t?.houses.includes(pt.house);
            return (
              <tr key={p} className={hl ? "highlight" : ""}>
                <td className="nowrap">{PLANET_GLYPHS[p]} {PLANETS[p]}</td>
                <td className="nowrap">{formatPos(pt.longitude)}{p !== "node" && (pt.speed ?? 0) < 0 ? " ℞" : ""}</td>
                <td>{pt.house}</td>
                <td className="num"><Score value={chart.dignities[p]?.total_score} /></td>
                <td>{CLASSICAL.includes(p) ? planetTags(chart, p) : <span className="muted small">外行星／交點：顯示與解讀用，不計分、不守護</span>}</td>
              </tr>
            );
          })}
          <tr><td>上升</td><td>{formatPos(chart.ascendant.longitude)}</td><td>1</td><td /><td /></tr>
          <tr><td>天頂</td><td>{formatPos(chart.midheaven.longitude)}</td><td>{chart.midheaven.house}</td><td /><td /></tr>
        </tbody>
      </table>
    </>
  );
}

// ── 行星狀態 ──────────────────────────────────────────────

export function DignityTab({ chart }: { chart: Analysis }) {
  const ranked = [...CLASSICAL].sort((a, b) => chart.dignities[b].total_score - chart.dignities[a].total_score);
  return (
    <>
      <p className="muted small">依分數由高到低排列。本質分數看「這顆星的品質」，偶然分數看「它有沒有力量、能不能發揮」。</p>
      <table>
        <thead><tr><th>行星</th><th className="num">本質</th><th className="num">偶然</th><th className="num">總分</th><th>計分明細</th></tr></thead>
        <tbody>
          {ranked.map((p) => {
            const d = chart.dignities[p];
            return (
              <tr key={p}>
                <td>
                  <strong>{PLANET_GLYPHS[p]} {PLANETS[p]}</strong>
                  <div className="muted small">{formatPos(chart.points[p].longitude)}・第 {chart.points[p].house} 宮</div>
                  <div className="muted small">廟主 {PLANETS[d.essential.domicile_lord as string]}・界主 {PLANETS[d.essential.term_lord as string]}</div>
                </td>
                <td className="num"><Score value={d.essential_score} /></td>
                <td className="num"><Score value={d.accidental_score} /></td>
                <td className="num"><strong><Score value={d.total_score} /></strong></td>
                <td>
                  {d.score_breakdown.map(([k, v]) => (
                    <span key={k} className={`tag ${v > 0 ? "good" : v < 0 ? "bad" : ""}`}>
                      {scoreLabel(k)} {v > 0 ? `+${v}` : v}
                    </span>
                  ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

// ── 關係矩陣 ──────────────────────────────────────────────

const ASPECT_SHORT: Record<string, string> = { conjunction: "☌", sextile: "⚹", square: "□", trine: "△", opposition: "☍" };

export function RelationsTab({ chart }: { chart: Analysis }) {
  const [sel, setSel] = useState<[string, string] | null>(null);
  const planets = ALL_PLANETS;
  const notes: string[] = [];
  for (const p of CLASSICAL) {
    const info = chart.relations.planets[p];
    if (!info) continue;
    if (info.overcome_by?.length) notes.push(`${PLANETS[p]}被${info.overcome_by.map((o) => PLANETS[o]).join("、")}主宰`);
    if (info.enclosure) notes.push(`${PLANETS[p]}被火星與土星圍攻`);
  }
  const selPair = sel ? pairOf(chart, sel[0], sel[1]) : undefined;
  return (
    <>
      <p className="muted small">整宮制相位：以星座計，容許度只用來判斷緊密（≤3°）與入相／出相。斜紋格為不合意（互相看不見）。點格子看接納與主宰。</p>
      <div style={{ overflowX: "auto" }}>
        <table className="matrix">
          <thead>
            <tr><th />{planets.map((p) => <th key={p} title={PLANETS[p]}>{PLANET_GLYPHS[p]}</th>)}</tr>
          </thead>
          <tbody>
            {planets.map((a, i) => (
              <tr key={a}>
                <th title={PLANETS[a]}>{PLANET_GLYPHS[a]}</th>
                {planets.map((b, j) => {
                  if (j >= i) return <td key={b} />;
                  const pair = pairOf(chart, a, b);
                  if (!pair) return <td key={b} />;
                  const rec = pair.reception && Object.values(pair.reception).some(Boolean);
                  const over = pair.overcoming && Object.values(pair.overcoming).some(Boolean);
                  const active = sel && sel[0] === a && sel[1] === b;
                  return (
                    <td key={b} className={pair.witnessing ? "" : "aversion"}
                      style={{ cursor: "pointer", outline: active ? "2px solid var(--accent)" : undefined }}
                      onClick={() => setSel([a, b])}
                      title={`${PLANETS[a]}－${PLANETS[b]}：${ASPECTS[pair.aspect] ?? pair.aspect}`}>
                      {pair.witnessing ? (
                        <>
                          <span style={{ fontWeight: pair.tight ? 700 : 400 }}>{ASPECT_SHORT[pair.aspect]}</span>
                          {pair.orb != null && <div className="muted" style={{ fontSize: 10 }}>{pair.orb.toFixed(0)}°{pair.applying ? "入" : pair.applying === false ? "出" : ""}</div>}
                        </>
                      ) : "·"}
                      {(rec || over) && <div style={{ fontSize: 10 }}>{rec ? "接" : ""}{over ? "宰" : ""}</div>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sel && selPair && (
        <div className="card" style={{ marginTop: 12 }}>
          <strong>{PLANETS[sel[0]]}－{PLANETS[sel[1]]}</strong>：{ASPECTS[selPair.aspect] ?? selPair.aspect}
          {selPair.orb != null && `，相距 ${selPair.orb.toFixed(1)}°`}
          {selPair.tight && "，緊密"}
          {selPair.applying === true && "，入相"}{selPair.applying === false && "，出相"}
          <ul className="small" style={{ margin: "8px 0 0", paddingLeft: 18 }}>
            {Object.entries(selPair.reception ?? {}).filter(([, v]) => v).map(([k, v]) => {
              const [x, , y] = k.split("_");
              return <li key={k}>{PLANETS[x]}接納{PLANETS[y]}（{v === "domicile" ? "以廟" : "以旺"}）</li>;
            })}
            {Object.entries(selPair.overcoming ?? {}).filter(([, v]) => v).map(([k, v]) => {
              const [x, , y] = k.split("_");
              return <li key={k}>{PLANETS[x]}主宰{PLANETS[y]}（{OVERCOMING[v as string] ?? v}）</li>;
            })}
            {!Object.values(selPair.reception ?? {}).some(Boolean) && !Object.values(selPair.overcoming ?? {}).some(Boolean) && (
              <li className="muted">沒有接納或主宰</li>
            )}
          </ul>
        </div>
      )}
      {notes.length > 0 && (
        <>
          <h3>需要注意</h3>
          <ul className="small">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
        </>
      )}
    </>
  );
}

function formulaZh(f: string) {
  return f.replace(/[a-z]+/g, (w) => PLANETS[w] ?? LOTS[w] ?? w).replace("ASC", "上升");
}

// ── 赫密斯點 ──────────────────────────────────────────────

export function LotsTab({ chart, highlight, readingMode }: { chart: Analysis; highlight: string[]; readingMode?: "pro" | "client" }) {
  const [own, setMode] = useState<"pro" | "client">("pro");
  const mode = readingMode ?? own;
  return (
    <>
      <p className="muted small">
        {chart.is_day ? "日間盤" : "夜間盤"}：{chart.is_day ? "" : "幸運點與精神點公式對調；"}其餘五點日夜不對調。
        幸運點與精神點的關係：<strong>{RELATIONS[chart.lots.fortune_spirit_relation] ?? chart.lots.fortune_spirit_relation}</strong>
      </p>
      <table>
        <thead><tr><th>赫密斯點</th><th>位置</th><th>宮</th><th>主星</th><th>主星落宮</th><th>主星看得到這個點？</th><th className="num">主星分數</th></tr></thead>
        <tbody>
          {Object.keys(LOTS).map((k) => {
            const lot = chart.lots[k];
            return (
              <tr key={k} className={highlight.includes(k) ? "highlight" : ""}>
                <td><strong>{LOTS[k]}</strong><div className="muted small">{LOT_THEMES[k]}</div><div className="muted small">{formulaZh(lot.formula)}</div></td>
                <td>{formatPos(lot.longitude)}</td>
                <td>{lot.house}</td>
                <td>{PLANETS[lot.ruler]}</td>
                <td>第 {lot.ruler_house} 宮</td>
                <td>{lot.ruler_witnesses
                  ? <span className="tag good">{RELATIONS[lot.ruler_relation] ?? lot.ruler_relation}</span>
                  : <span className="tag bad">不合意</span>}</td>
                <td className="num"><Score value={lot.ruler_total_score} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="row" style={{ margin: "20px 0 8px" }}>
        <h3 style={{ margin: 0 }}>解讀</h3>
        <span className="spacer" />
        {!readingMode && <ReadingMode mode={mode} setMode={setMode} />}
      </div>
      <LotReading chart={chart} mode={mode} />
    </>
  );
}

// ── 本年時運（小限） ──────────────────────────────────────

export function ProfectionTab({ chart }: { chart: Analysis }) {
  const pf = chart.timing.profection;
  const rows = Array.from({ length: 12 }, (_, i) => pf.age - 2 + i).filter((a) => a >= 0);
  return (
    <>
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <div><div className="muted small">{chart.timing.on} 時年齡</div><strong style={{ fontSize: 20 }}>{pf.age} 歲</strong></div>
          <div><div className="muted small">小限宮</div><strong style={{ fontSize: 20 }}>第 {pf.house} 宮・{SIGNS[pf.sign]}</strong></div>
          <div><div className="muted small">年主星</div><strong style={{ fontSize: 20 }}>{PLANET_GLYPHS[pf.lord_of_year]} {PLANETS[pf.lord_of_year]}</strong></div>
          <div><div className="muted small">年主星分數</div><strong style={{ fontSize: 20 }}><Score value={pf.lord_total_score} /></strong></div>
        </div>
        <p className="small" style={{ marginBottom: 0 }}>
          今年主題落在「{HOUSE_TOPICS[pf.house]}」。年主星{PLANETS[pf.lord_of_year]}在本命第 {pf.lord_house} 宮（{HOUSE_TOPICS[pf.lord_house]}），
          今年的事情多半透過這個領域發生。
          {pf.planets_in_sign.length > 0
            ? `本命${pf.planets_in_sign.map((p) => PLANETS[p]).join("、")}在小限星座，今年會被啟動。`
            : "小限星座內沒有本命行星。"}
        </p>
      </div>
      <h3>前後幾年</h3>
      <table>
        <thead><tr><th>年齡</th><th>小限宮</th><th>星座</th><th>年主星</th><th>年主星落宮</th><th className="num">年主星分數</th></tr></thead>
        <tbody>
          {rows.map((age) => {
            const house = (age % 12) + 1;
            const sign = (chart.ascendant.sign + age) % 12;
            const lord = SIGN_RULERS[sign];
            return (
              <tr key={age} className={age === pf.age ? "highlight" : ""}>
                <td>{age}</td>
                <td>第 {house} 宮 <span className="muted small">{HOUSE_TOPICS[house]}</span></td>
                <td>{SIGNS[sign]}</td>
                <td>{PLANETS[lord]}</td>
                <td>第 {chart.points[lord].house} 宮</td>
                <td className="num"><Score value={chart.dignities[lord]?.total_score} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}

// ── 黃道釋放 ──────────────────────────────────────────────

function years(p: Period) {
  return (new Date(p.end).getTime() - new Date(p.start).getTime()) / (365.2422 * 86400000);
}

function periodTags(p: Period) {
  return (
    <>
      {p.fortune_angle === "peak_strongest" && <span className="tag good">頂峰（幸運點第 10 宮）</span>}
      {p.fortune_angle === "peak" && <span className="tag">頂峰（幸運點始宮）</span>}
      {p.loosing_of_bond && <span className="tag bad">解開束縛</span>}
    </>
  );
}

function Timeline({ periods, current, onPick }: { periods: Period[]; current?: Period; onPick?: (p: Period) => void }) {
  const total = periods.reduce((s, p) => s + years(p), 0);
  return (
    <div className="timeline">
      {periods.map((p) => (
        <div key={p.start} className={`${p.fortune_angle ? "peak" : ""} ${current && current.start === p.start ? "now" : ""}`}
          style={{ width: `${(years(p) / total) * 100}%`, cursor: onPick ? "pointer" : undefined }}
          title={`${SIGNS[p.sign]} ${p.start} – ${p.end}`} onClick={() => onPick?.(p)}>
          {SIGNS[p.sign]}{p.loosing_of_bond ? "⇄" : ""}
        </div>
      ))}
    </div>
  );
}

export function ReleasingTab({ chart }: { chart: Analysis }) {
  const [lot, setLot] = useState<"spirit" | "fortune">("spirit");
  const zr: Releasing = chart.timing.releasing[lot];
  const cur = zr.current;
  const [picked, setPicked] = useState<string | null>(null);
  const l1 = zr.periods.find((p) => p.start === picked) ?? zr.periods.find((p) => cur && p.start === cur.level1.start) ?? zr.periods[0];
  const isCurrentL1 = cur && l1.start === cur.level1.start;
  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <div className="topics">
          {(["spirit", "fortune"] as const).map((k) => (
            <button key={k} className={lot === k ? "active" : ""} onClick={() => { setLot(k); setPicked(null); }}>
              從{LOTS[k]}釋放
            </button>
          ))}
        </div>
        <span className="muted small">{lot === "spirit" ? "看事業、志向與主動作為的章節" : "看身體、物質與外在際遇的章節"}</span>
      </div>

      {cur && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="muted small">{chart.timing.on} 所在的時期</div>
          {(["level1", "level2", "level3"] as const).map((lv, i) => (
            <div key={lv} style={{ marginTop: 6 }}>
              <span className="muted small">第 {i + 1} 層</span>{" "}
              <strong>{SIGNS[cur[lv].sign]}</strong>（主星 {PLANETS[SIGN_RULERS[cur[lv].sign]]}）
              <span className="muted small"> {cur[lv].start} – {cur[lv].end}</span> {periodTags(cur[lv])}
            </div>
          ))}
        </div>
      )}

      <h3>一生的大章節（第 1 層）</h3>
      <p className="muted small">點選章節可展開第 2 層。底色為頂峰期，外框為目前所在。</p>
      <Timeline periods={zr.periods} current={cur?.level1} onPick={(p) => setPicked(p.start)} />
      <div className="row muted small" style={{ justifyContent: "space-between", marginTop: 4 }}>
        <span>{zr.periods[0].start}</span><span>{zr.periods[zr.periods.length - 1].end}</span>
      </div>

      <h3>{SIGNS[l1.sign]}章節（{l1.start} – {l1.end}）的第 2 層</h3>
      {l1.sub && <Timeline periods={l1.sub} current={isCurrentL1 ? cur?.level2 : undefined} />}
      <table style={{ marginTop: 12 }}>
        <thead><tr><th>星座</th><th>主星</th><th>開始</th><th>結束</th><th>標記</th></tr></thead>
        <tbody>
          {l1.sub?.map((p) => (
            <tr key={p.start} className={isCurrentL1 && cur?.level2.start === p.start ? "highlight" : ""}>
              <td>{SIGNS[p.sign]}</td>
              <td>{PLANETS[SIGN_RULERS[p.sign]]}</td>
              <td>{p.start}</td>
              <td>{p.end}</td>
              <td>{periodTags(p)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}


// ── 解讀（草稿） ──────────────────────────────────────────

export function LotReading({ chart, mode }: { chart: Analysis; mode: "pro" | "client" }) {
  return (
    <div className="readings">
      {(["fortune", "spirit"] as const).map((k) => {
        const lot = chart.lots[k];
        const rule = RULES.find((r) => r.id === `${k}.house.${lot.house}`);
        const mod = rulerModifier(lot.ruler_witnesses, lot.ruler_total_score, LOTS[k], PLANETS[lot.ruler]);
        if (!rule) return null;
        return (
          <div key={k} className="reading">
            <div className="row" style={{ gap: 8 }}>
              <strong>{LOTS[k]}・第 {lot.house} 宮・{SIGNS[lot.sign]}</strong>
              <span className={`tag ${rule.status === "reviewed" ? "good" : "draft"}`}>{rule.status === "reviewed" ? "已審" : "草稿"}</span>
              {rule.tags.slice(1).map((t) => <span key={t} className="tag">{t}</span>)}
            </div>
            <p>{mode === "pro" ? rule.pro : rule.client}</p>
            <p>{mode === "pro" ? mod.pro : mod.client}</p>
            {mode === "pro" && <p className="muted small">條目 {rule.id}・來源：{rule.source}</p>}
          </div>
        );
      })}
    </div>
  );
}

export function ReadingMode({ mode, setMode }: { mode: "pro" | "client"; setMode: (m: "pro" | "client") => void }) {
  return (
    <div className="topics">
      <button className={mode === "pro" ? "active" : ""} onClick={() => setMode("pro")}>專業版</button>
      <button className={mode === "client" ? "active" : ""} onClick={() => setMode("client")}>客戶版</button>
    </div>
  );
}

// ── 解讀分頁：行星、赫密斯點、時運 ─────────────────────────

/** 這張卡用到的條目只要有一條還是草稿，就標「草稿」 */
function Draft({ ids }: { ids: string[] }) {
  const rs = ids.map((id) => rule(id)).filter(Boolean);
  if (!rs.length) return null;
  return rs.some((r) => r!.status !== "reviewed")
    ? <span className="tag draft" title="含 Claude 起草、尚待審閱的條目">草稿</span>
    : <span className="tag good" title="這張卡用到的條目都已審閱">已審</span>;
}

function RuleText({ id, mode, planet }: { id: string; mode: "pro" | "client"; planet?: string }) {
  const r = rule(id);
  if (!r) return null;
  const text = mode === "pro" ? r.pro : r.client;
  return <p>{planet ? fill(text, planet) : text}</p>;
}

export function ReadingsTab({ chart, topic, readingMode }: { chart: Analysis; topic: string | null; readingMode?: "pro" | "client" }) {
  const [own, setMode] = useState<"pro" | "client">("client");
  const mode = readingMode ?? own;
  const t = topic ? TOPICS[topic] : null;
  const relevant = (p: string) => {
    if (!t) return true;
    const ruled = t.houses.map((h) => SIGN_RULERS[houseSign(chart, h)]);
    return t.houses.includes(chart.points[p].house) || ruled.includes(p);
  };
  const planets = CLASSICAL.filter(relevant);
  const pf = chart.timing.profection;
  const cur = chart.timing.releasing.spirit.current;
  const curF = chart.timing.releasing.fortune.current;
  const zrKey = (p?: { fortune_angle: string | null; loosing_of_bond: boolean }) =>
    !p ? null : p.loosing_of_bond ? "loosing" : p.fortune_angle ?? "quiet";
  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <p className="muted small" style={{ margin: 0 }}>
          條目是 Claude 起草的，可在「條目庫」審閱修改。{t && `目前只列出與「${t.label}」相關的行星。`}
        </p>
        <span className="spacer" />
        {!readingMode && <ReadingMode mode={mode} setMode={setMode} />}
      </div>

      {!t && (
        <>
          <h3>生命基調</h3>
          <div className="readings">
            <div className="reading">
              <div className="row" style={{ gap: 8 }}>
                <strong>{chart.is_day ? "日生盤" : "夜生盤"}・上升{SIGNS[chart.ascendant.sign]}・命主星{PLANETS[SIGN_RULERS[chart.ascendant.sign]]}</strong>
                <Draft ids={[`sect.${chart.is_day ? "day" : "night"}`, `asc.sign.${chart.ascendant.sign}`]} />
              </div>
              <RuleText id={`sect.${chart.is_day ? "day" : "night"}`} mode={mode} />
              <RuleText id={`asc.sign.${chart.ascendant.sign}`} mode={mode} />
            </div>
          </div>
        </>
      )}

      <h3>行星</h3>
      <div className="readings">
        {planets.map((p) => {
          const d = chart.dignities[p];
          const pt = chart.points[p];
          const conds = conditionRules(p, d);
          return (
            <div key={p} className="reading">
              <div className="row" style={{ gap: 8 }}>
                <strong>{PLANET_GLYPHS[p]} {PLANETS[p]}・第 {pt.house} 宮・{SIGNS[pt.sign]}</strong>
                <Score value={d.total_score} />
                <Draft ids={[`planet.${p}.house.${pt.house}`, ...conds.map((r) => r.id)]} />
              </div>
              <RuleText id={`planet.${p}.house.${pt.house}`} mode={mode} />
              {conds.length > 0 && (
                <ul className="cond-list">
                  {conds.map((r) => (
                    <li key={r.id}><span className={`tag ${r.strength > 0 ? "good" : r.strength < 0 ? "bad" : ""}`}>{r.condition.replace("行星", "")}</span>
                      {fill(mode === "pro" ? r.pro : r.client, p)}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>

      <h3>赫密斯點</h3>
      <LotReading chart={chart} mode={mode} />
      <div className="readings" style={{ marginTop: 12 }}>
        <div className="reading">
          <div className="row" style={{ gap: 8 }}>
            <strong>幸運點與精神點：{RELATIONS[chart.lots.fortune_spirit_relation] ?? "不合意"}</strong>
            <Draft ids={[`fortune_spirit.${chart.lots.fortune_spirit_relation}`]} />
          </div>
          <RuleText id={`fortune_spirit.${chart.lots.fortune_spirit_relation}`} mode={mode} />
        </div>
        {["eros", "necessity", "courage", "victory", "nemesis"].filter((k) => !t || t.lots.includes(k) || t.houses.includes(chart.lots[k].house)).map((k) => {
          const lot = chart.lots[k];
          return (
            <div key={k} className="reading">
              <div className="row" style={{ gap: 8 }}>
                <strong>{LOTS[k]}・第 {lot.house} 宮・{SIGNS[lot.sign]}</strong>
                <span className="muted small">{LOT_THEMES[k]}</span>
                <Draft ids={[`${k}.house.${lot.house}`]} />
              </div>
              <RuleText id={`${k}.house.${lot.house}`} mode={mode} />
            </div>
          );
        })}
      </div>

      <h3>{chart.timing.on} 的時運</h3>
      <div className="readings">
        <div className="reading">
          <div className="row" style={{ gap: 8 }}>
            <strong>{pf.age} 歲・小限第 {pf.house} 宮・年主星{PLANETS[pf.lord_of_year]}</strong>
            <Draft ids={[`profection.house.${pf.house}`, `profection.lord.${pf.lord_of_year}`, `profection.lord.house.${pf.lord_house}`]} />
          </div>
          <RuleText id={`profection.house.${pf.house}`} mode={mode} />
          <RuleText id={`profection.lord.${pf.lord_of_year}`} mode={mode} />
          <RuleText id={`profection.lord.house.${pf.lord_house}`} mode={mode} />
        </div>
        {([["spirit", cur], ["fortune", curF]] as const).map(([lot, c]) => c && (
          <div key={lot} className="reading">
            <div className="row" style={{ gap: 8 }}>
              <strong>從{LOTS[lot]}釋放・第 1 層{SIGNS[c.level1.sign]}・第 2 層{SIGNS[c.level2.sign]}</strong>
              <Draft ids={[`releasing.${lot}`, `releasing.${zrKey(c.level1)}`, `releasing.${zrKey(c.level2)}`]} />
            </div>
            <RuleText id={`releasing.${lot}`} mode={mode} />
            <p><span className="tag">第 1 層</span>{(mode === "pro" ? rule(`releasing.${zrKey(c.level1)}`)?.pro : rule(`releasing.${zrKey(c.level1)}`)?.client)}</p>
            <p><span className="tag">第 2 層</span>{(mode === "pro" ? rule(`releasing.${zrKey(c.level2)}`)?.pro : rule(`releasing.${zrKey(c.level2)}`)?.client)}</p>
          </div>
        ))}
      </div>
    </>
  );
}
