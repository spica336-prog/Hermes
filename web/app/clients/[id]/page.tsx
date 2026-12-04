"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ChartSummary } from "@/components/ChartSummary";
import { ChartWheel, type WheelStyle } from "@/components/ChartWheel";
import { DignityTab, LotsTab, OverviewTab, ProfectionTab, ReadingsTab, RelationsTab, ReleasingTab } from "@/components/WorkbenchTabs";
import { api, type Analysis, type Client } from "@/lib/api";
import { TOPICS } from "@/lib/labels";
import { TransitsTab } from "@/components/TransitsTab";
import { SessionsTab } from "@/components/SessionsTab";

const TABS = [
  ["overview", "總覽"], ["dignity", "行星狀態"], ["relations", "關係矩陣"],
  ["lots", "赫密斯點"], ["profection", "本年時運"], ["releasing", "黃道釋放"], ["transits", "行運"], ["readings", "解讀"], ["sessions", "記錄"],
] as const;
type Tab = (typeof TABS)[number][0];

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function readPref<T extends string>(key: string, fallback: T): T {
  try {
    return (window.localStorage.getItem(key) as T) || fallback;
  } catch {
    return fallback;
  }
}

export default function WorkbenchPage() {
  const { id } = useParams<{ id: string }>();
  const [client, setClient] = useState<Client | null>(null);
  const [chart, setChart] = useState<Analysis | null>(null);
  const [on, setOn] = useState(today());
  const [tab, setTab] = useState<Tab>("overview");
  const [topic, setTopic] = useState<string | null>(null);
  const [wheelStyle, setWheelStyle] = useState<WheelStyle>("sign");
  const [error, setError] = useState("");

  useEffect(() => setWheelStyle(readPref<WheelStyle>("hermes.wheelStyle", "sign")), []);
  useEffect(() => {
    api.client(id).then(setClient).catch((e) => setError(e.message));
  }, [id]);
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(on)) return;
    api.chart(id, on).then(setChart).catch((e) => setError(e.message));
  }, [id, on]);

  function chooseStyle(s: WheelStyle) {
    setWheelStyle(s);
    try { window.localStorage.setItem("hermes.wheelStyle", s); } catch {}
  }

  const t = topic ? TOPICS[topic] : null;

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <Link href="/" className="small">← 客戶列表</Link>
      </div>
      <div className="row" style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>{client?.name ?? "…"}</h1>
        {client && (
          <span className="muted small">
            {client.birth_local.replace("T", " ")}・{client.tz}・{client.place || `${client.latitude}, ${client.longitude}`}
            {client.time_source && `・時間來源：${client.time_source}`}
          </span>
        )}
        <span className="spacer" />
        <label className="row small" style={{ margin: 0, gap: 6 }}>
          時運日期
          <input type="date" value={on} onChange={(e) => setOn(e.target.value)} style={{ width: 160 }} />
        </label>
        <Link href={`/clients/${id}/report`} className="button">報告</Link>
        <Link href={`/clients/${id}/edit`} className="button">編輯資料</Link>
      </div>

      {error && <p className="error">{error}</p>}
      {chart && <ChartSummary chart={chart} />}
      {chart?.warnings.map((w) => <div key={w} className="warning">⚠ {w}</div>)}

      {chart && (
        <div className="workbench">
          <div>
            <div className="card">
              <ChartWheel chart={chart} style={wheelStyle} highlightHouses={t?.houses} highlightLots={t?.lots} />
              <div className="legend small">
                <span><i style={{ background: "var(--good)" }} />三分</span>
                <span><i style={{ background: "var(--water)" }} />六分</span>
                <span><i style={{ background: "var(--bad)" }} />四分／對分</span>
                <span className="muted">實線＝3° 內緊密，虛線＝較寬</span>
              </div>
              <p className="muted small" style={{ margin: "0 0 8px" }}>
                內圈：⊗ 幸運點・精 精神點・愛 愛欲點・必 必然點・勇 勇氣點・勝 勝利點・報 報應點。滑鼠移到行星上可只看它的相位。
              </p>
              <div className="row small" style={{ justifyContent: "space-between" }}>
                <span className="muted">
                  {chart.is_day ? "日間盤" : "夜間盤"}（太陽高度 {chart.sun_altitude.toFixed(1)}°）
                </span>
                <span className="topics">
                  <button className={wheelStyle === "sign" ? "active" : ""} onClick={() => chooseStyle("sign")}>樣式 A：星座對齊</button>
                  <button className={wheelStyle === "degree" ? "active" : ""} onClick={() => chooseStyle("degree")}>樣式 B：上升度數在左</button>
                </span>
              </div>
            </div>
            <div className="card" style={{ marginTop: 12 }}>
              <div className="muted small" style={{ marginBottom: 6 }}>解盤主題（標出相關宮位與赫密斯點）</div>
              <div className="topics">
                <button className={!topic ? "active" : ""} onClick={() => setTopic(null)}>全部</button>
                {Object.entries(TOPICS).map(([k, v]) => (
                  <button key={k} className={topic === k ? "active" : ""} onClick={() => setTopic(k)}>{v.label}</button>
                ))}
              </div>
            </div>
            {client?.notes && (
              <div className="card small" style={{ marginTop: 12, whiteSpace: "pre-wrap" }}>
                <div className="muted" style={{ marginBottom: 4 }}>備註</div>{client.notes}
              </div>
            )}
          </div>
          <div className="card">
            <div className="tabs">
              {TABS.map(([k, label]) => (
                <button key={k} className={`tab ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{label}</button>
              ))}
            </div>
            {tab === "overview" && <OverviewTab chart={chart} topic={topic} />}
            {tab === "dignity" && <DignityTab chart={chart} />}
            {tab === "relations" && <RelationsTab chart={chart} />}
            {tab === "lots" && <LotsTab chart={chart} highlight={t?.lots ?? []} />}
            {tab === "profection" && <ProfectionTab chart={chart} />}
            {tab === "releasing" && <ReleasingTab chart={chart} />}
            {tab === "transits" && <TransitsTab chart={chart} />}
            {tab === "readings" && <ReadingsTab chart={chart} topic={topic} />}
            {tab === "sessions" && <SessionsTab clientId={id} />}
          </div>
        </div>
      )}
      {!chart && !error && <p className="muted">計算中…</p>}
    </>
  );
}
