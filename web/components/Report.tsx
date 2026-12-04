"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ChartSummary } from "@/components/ChartSummary";
import { ChartWheel, type WheelStyle } from "@/components/ChartWheel";
import { DignityTab, LotsTab, OverviewTab, ProfectionTab, ReadingsTab, ReleasingTab } from "@/components/WorkbenchTabs";
import { api, type Analysis, type Client } from "@/lib/api";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 可列印的客戶報告：把工作台各分頁依序排成一份文件。 */
export function Report({ id }: { id: string }) {
  const [client, setClient] = useState<Client | null>(null);
  const [chart, setChart] = useState<Analysis | null>(null);
  const [mode, setMode] = useState<"pro" | "client">("client");
  const [style, setStyle] = useState<WheelStyle>("sign");
  const [error, setError] = useState("");
  const [canPrint, setCanPrint] = useState(true);
  const on = today();

  useEffect(() => {
    try {
      setStyle((localStorage.getItem("hermes.wheelStyle") as WheelStyle) || "sign");
    } catch {}
    // 在 claude.ai 網頁裡無法開啟列印視窗
    setCanPrint(!(window as unknown as { claude?: unknown }).claude);
    api.client(id).then(setClient).catch((e) => setError(e.message));
    api.chart(id, on).then(setChart).catch((e) => setError(e.message));
  }, [id, on]);

  return (
    <div className="report">
      <div className="row no-print" style={{ marginBottom: 16 }}>
        <Link href={`/clients/${id}`} className="small">← 回工作台</Link>
        <span className="spacer" />
        <span className="muted small">解讀文字</span>
        <div className="topics">
          <button className={mode === "client" ? "active" : ""} onClick={() => setMode("client")}>客戶版</button>
          <button className={mode === "pro" ? "active" : ""} onClick={() => setMode("pro")}>專業版</button>
        </div>
        {canPrint
          ? <button className="primary" onClick={() => window.print()}>列印／存成 PDF</button>
          : <span className="muted small">在離線版中可以列印</span>}
      </div>
      {error && <p className="error">{error}</p>}
      {client && chart && (
        <>
          <header className="report-head">
            <h1>{client.name} 的本命盤</h1>
            <p className="muted">
              {client.birth_local.replace("T", " ").slice(0, 16)}（{client.tz}）・{client.place || `${client.latitude}, ${client.longitude}`}
              {client.time_source && `・時間來源：${client.time_source}`}
            </p>
            <p className="muted small">報告日期 {on}・整宮制・回歸黃道・JPL DE440s 星曆</p>
          </header>
          {chart.warnings.map((w) => <div key={w} className="warning">⚠ {w}</div>)}
          <ChartSummary chart={chart} />
          <section className="report-wheel"><ChartWheel chart={chart} style={style} /></section>
          <section><h2>行星位置與狀態</h2><OverviewTab chart={chart} topic={null} /></section>
          <section><h2>行星分數</h2><DignityTab chart={chart} /></section>
          <section><h2>赫密斯點</h2><LotsTab chart={chart} highlight={[]} readingMode={mode} /></section>
          <section><h2>本年時運（小限）</h2><ProfectionTab chart={chart} /></section>
          <section><h2>黃道釋放</h2><ReleasingTab chart={chart} /></section>
          <section><h2>解讀</h2><ReadingsTab chart={chart} topic={null} readingMode={mode} /></section>
        </>
      )}
      {!chart && !error && <p className="muted">計算中…</p>}
    </div>
  );
}
