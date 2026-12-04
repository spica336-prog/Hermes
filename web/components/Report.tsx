"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChartSummary } from "@/components/ChartSummary";
import { ChartWheel, type WheelStyle } from "@/components/ChartWheel";
import { DignityTab, LotsTab, OverviewTab, ProfectionTab, ReleasingTab } from "@/components/WorkbenchTabs";
import { api, type Analysis, type Client } from "@/lib/api";
import { TOPICS } from "@/lib/labels";
import { RULES } from "@/lib/interpretations";
import { reviewedCount } from "@/lib/rule-edits";
import {
  blocksToText, buildChapter, CHAPTERS, defaultReport, parseText,
  type Block, type ReportDoc, type ReportState,
} from "@/lib/report";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

type Brand = { name: string; logo: string };

/** 把上傳的標誌縮到最長邊 480px，存成 PNG data URL */
function shrinkImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 480 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

const NUM = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];
const stateOf = ({ on, mode, chapters, topics, overrides, closing, astrologer, reviewedOnly }: ReportDoc): ReportState =>
  ({ on, mode, chapters, topics, overrides, closing, astrologer, reviewedOnly });
const hhmm = (iso?: string) => (iso ? new Date(iso).toLocaleString("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
      {blocks.map((b, i) => (
        <div key={i} className="report-block">
          {b.title && <h3>{b.title}</h3>}
          {b.paras.map((p, j) => <p key={j}>{p}</p>)}
        </div>
      ))}
    </>
  );
}

/** 一章：自動產生的文字，或占星師改寫過的文字。 */
function Chapter({ n, title, generated, override, onSave, placeholder }: {
  n: string; title: string; generated: Block[]; override?: string; onSave: (text: string | null) => void; placeholder?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const blocks = override != null ? parseText(override) : generated;
  const start = () => {
    setDraft(override ?? blocksToText(generated));
    setEditing(true);
  };
  return (
    <section className="report-chapter">
      <div className="row chapter-head">
        <h2>{n}{title}</h2>
        <span className="spacer" />
        {override != null && !placeholder && <span className="tag no-print" title="這一章是你改寫過的文字">已改寫</span>}
        {!editing && <button className="no-print" onClick={start}>{placeholder && !override ? "撰寫" : "編修"}</button>}
      </div>
      {editing ? (
        <div className="no-print">
          <textarea className="chapter-edit" value={draft} onChange={(e) => setDraft(e.target.value)} rows={Math.min(30, Math.max(8, draft.split("\n").length + 2))}
            placeholder={placeholder ?? "以「## 」開頭的一行是小標題，段落之間空一行。"} autoFocus />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" onClick={() => { onSave(draft.trim() ? draft : placeholder ? "" : null); setEditing(false); }}>完成</button>
            <button onClick={() => setEditing(false)}>取消</button>
            <span className="spacer" />
            {override != null && !placeholder && (
              <button onClick={() => { onSave(null); setEditing(false); }} title="捨棄改寫，回到條目庫自動產生的文字">還原自動文字</button>
            )}
          </div>
          {!placeholder && <p className="muted small">以「## 」開頭的一行是小標題，段落之間空一行。改寫後，切換客戶版／專業版或主題不會再改動這一章。</p>}
        </div>
      ) : blocks.length ? <Blocks blocks={blocks} /> : <p className="muted no-print">{placeholder ? "還沒寫。按「撰寫」加上你想對客戶說的話。" : "這一章沒有內容。"}</p>}
    </section>
  );
}

/** 客戶解盤報告：依規劃書的章節排版，可勾選章節、改寫文字、封存版本，內容存在客戶資料裡。 */
export function Report({ id }: { id: string }) {
  const [client, setClient] = useState<Client | null>(null);
  const [doc, setDoc] = useState<ReportDoc | null>(null);
  const [chart, setChart] = useState<Analysis | null>(null);
  const [style, setStyle] = useState<WheelStyle>("sign");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [canPrint, setCanPrint] = useState(true);
  const [brand, setBrand] = useState<Brand>({ name: "", logo: "" });
  const [brandMsg, setBrandMsg] = useState("");
  const [showSettings, setShowSettings] = useState(true);
  const dirty = useRef(false);

  useEffect(() => {
    try {
      setStyle((localStorage.getItem("hermes.wheelStyle") as WheelStyle) || "sign");
    } catch {}
    // 在 claude.ai 網頁裡無法開啟列印視窗
    setCanPrint(!(window as unknown as { claude?: unknown }).claude);
    api.client(id).then(setClient).catch((e) => setError(e.message));
    api.setting<Brand>("brand").then((b) => b && setBrand({ name: b.name ?? "", logo: b.logo ?? "" })).catch(() => {});
    api.report(id)
      .then((d) => setDoc(d ? { ...defaultReport(today()), ...d } : defaultReport(today())))
      .catch(() => setDoc(defaultReport(today())));
  }, [id]);

  const on = doc?.on;
  useEffect(() => {
    if (!on) return;
    setChart(null);
    api.chart(id, on).then(setChart).catch((e) => setError(e.message));
  }, [id, on]);

  // 修改後 0.8 秒自動存檔
  useEffect(() => {
    if (!doc || !dirty.current) return;
    setSaved("saving");
    const t = setTimeout(() => {
      api.saveReport(id, doc)
        .then((d) => { setSaved("saved"); setDoc((cur) => (cur ? { ...cur, updated_at: d.updated_at } : cur)); })
        .catch(() => setSaved("error"));
      dirty.current = false;
    }, 800);
    return () => clearTimeout(t);
  }, [id, doc]);

  const saveBrand = (b: Brand) => {
    setBrandMsg("儲存中…");
    api.saveSetting("brand", b).then(() => setBrandMsg("已儲存")).catch(() => setBrandMsg("⚠ 沒有存到"));
  };

  const update = (patch: Partial<ReportDoc>) => {
    dirty.current = true;
    setDoc((d) => (d ? { ...d, ...patch } : d));
  };

  const chapters = useMemo(() => {
    if (!doc || !chart) return [];
    return CHAPTERS.filter((c) => doc.chapters.includes(c.key)).map((c) => ({ ...c, generated: buildChapter(c.key, chart, doc) }));
  }, [doc, chart]);

  if (error) return <div className="report"><p className="error">{error}</p></div>;
  if (!doc || !client) return <div className="report"><p className="muted">載入中…</p></div>;

  const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]);
  const archive = () => {
    const v = { saved_at: new Date().toISOString(), label: `${doc.on} ${doc.mode === "client" ? "客戶版" : "專業版"}`, state: stateOf(doc) };
    update({ versions: [v, ...(doc.versions ?? [])].slice(0, 20) });
  };
  let n = 0;

  return (
    <div className="report">
      <div className="row no-print" style={{ marginBottom: 12 }}>
        <Link href={`/clients/${id}`} className="small">← 回工作台</Link>
        <span className="spacer" />
        <span className="muted small" aria-live="polite">
          {saved === "saving" ? "儲存中…" : saved === "error" ? "⚠ 沒有存到，請再改一次或重新整理" : doc.updated_at ? `已儲存 ${hhmm(doc.updated_at)}` : ""}
        </span>
        <button onClick={() => setShowSettings((s) => !s)}>{showSettings ? "收起設定" : "報告設定"}</button>
        {canPrint
          ? <button className="primary" onClick={() => window.print()}>列印／存成 PDF</button>
          : <span className="muted small">在離線版中可以列印</span>}
      </div>

      {showSettings && (
        <div className="card report-settings no-print">
          <div className="settings-grid">
            <div>
              <div className="label">章節</div>
              {CHAPTERS.map((c) => (
                <label key={c.key} className="check">
                  <input type="checkbox" checked={doc.chapters.includes(c.key)} onChange={() => update({ chapters: toggle(doc.chapters, c.key) })} />
                  <span>{c.title}</span><span className="muted small">{c.hint}</span>
                </label>
              ))}
            </div>
            <div>
              <div className="label">解讀文字</div>
              <div className="topics" style={{ marginBottom: 12 }}>
                <button className={doc.mode === "client" ? "active" : ""} onClick={() => update({ mode: "client" })}>客戶版</button>
                <button className={doc.mode === "pro" ? "active" : ""} onClick={() => update({ mode: "pro" })}>專業版</button>
              </div>
              <div className="label">客戶關心的主題</div>
              <div className="topics" style={{ marginBottom: 12 }}>
                {Object.entries(TOPICS).map(([k, t]) => (
                  <button key={k} className={doc.topics.includes(k) ? "active" : ""} onClick={() => update({ topics: toggle(doc.topics, k) })}>{t.label}</button>
                ))}
              </div>
              <label className="field">
                <span className="label">報告日期（時運以這天計算）</span>
                <input type="date" value={doc.on} onChange={(e) => e.target.value && update({ on: e.target.value })} />
              </label>
              <label className="field">
                <span className="label">解盤占星師（印在封面）</span>
                <input value={doc.astrologer} onChange={(e) => update({ astrologer: e.target.value })} placeholder="例如：Acon" />
              </label>
              <div className="label" style={{ marginTop: 12 }}>品牌（所有客戶的報告共用）</div>
              <div className="brand-edit">
                {brand.logo ? <img src={brand.logo} alt="品牌標誌" /> : <span className="brand-placeholder muted small">沒有標誌</span>}
                <div style={{ flex: 1, display: "grid", gap: 6 }}>
                  <input value={brand.name} placeholder="品牌名稱，例如：Acon 占星工作室" aria-label="品牌名稱"
                    onChange={(e) => setBrand((b) => ({ ...b, name: e.target.value }))}
                    onBlur={() => saveBrand(brand)} />
                  <div className="row" style={{ gap: 6 }}>
                    <label className="button small" style={{ margin: 0 }}>
                      {brand.logo ? "換標誌" : "上傳標誌"}
                      <input type="file" accept="image/*" hidden onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = "";
                        if (!f) return;
                        try {
                          const logo = await shrinkImage(f);
                          const next = { ...brand, logo };
                          setBrand(next);
                          saveBrand(next);
                        } catch {
                          setBrandMsg("這個圖片讀不進來，請換 PNG 或 JPG");
                        }
                      }} />
                    </label>
                    {brand.logo && <button className="small" onClick={() => { const next = { ...brand, logo: "" }; setBrand(next); saveBrand(next); }}>移除標誌</button>}
                    <span className="muted small">{brandMsg}</span>
                  </div>
                </div>
              </div>
              <div className="label" style={{ marginTop: 12 }}>版本</div>
              <div className="row">
                <button onClick={archive} title="把目前的設定與改寫文字存成一個版本，之後可以載回">封存這一版</button>
                <span className="muted small">最多保留 20 版</span>
              </div>
              {(doc.versions ?? []).length > 0 && (
                <ul className="versions">
                  {doc.versions!.map((v) => (
                    <li key={v.saved_at}>
                      <span>{hhmm(v.saved_at)}・{v.label}</span>
                      <button className="small" onClick={() => update({ ...v.state })}>載入</button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <label className="check" style={{ marginBottom: 6 }}>
            <input type="checkbox" checked={!!doc.reviewedOnly} onChange={(e) => update({ reviewedOnly: e.target.checked })} />
            <span>只用已審的條目</span>
            <span className="muted small">條目庫已審 {reviewedCount()} / {RULES.length} 條；勾選後，還是草稿的段落不會出現在報告裡</span>
          </label>
          <p className="muted small" style={{ marginBottom: 0 }}>
            條目可以到 <Link href="/rules">條目庫</Link> 審閱修改；這份報告裡不合適的段落也可以按每章的「編修」直接改寫，改寫只影響這位客戶，會自動存檔。
          </p>
        </div>
      )}

      {!chart && <p className="muted">計算中…</p>}
      {chart && (
        <>
          {doc.chapters.includes("cover") && (
            <section className="report-cover">
              {brand.logo && <img className="cover-logo" src={brand.logo} alt={brand.name || "品牌標誌"} />}
              <p className="muted small">{brand.name ? `${brand.name}・` : ""}本命盤解讀</p>
              <h1>{client.name}</h1>
              <p className="muted">
                {client.birth_local.replace("T", " ").slice(0, 16)}（{client.tz}）・{client.place || `${client.latitude}, ${client.longitude}`}
                {client.time_source && `・時間來源：${client.time_source}`}
              </p>
              <div className="report-wheel"><ChartWheel chart={chart} style={style} /></div>
              <ChartSummary chart={chart} />
              <p className="muted small">
                {doc.astrologer && <>解盤：{doc.astrologer}・</>}報告日期 {doc.on}・整宮制・回歸黃道・JPL DE440s 星曆
              </p>
              {chart.warnings.map((w) => <div key={w} className="warning">⚠ {w}</div>)}
            </section>
          )}
          {chapters.filter((c) => c.key !== "cover").map((c) => {
            const label = `${NUM[n++] ?? n}、`;
            if (c.key === "appendix") {
              return (
                <section key={c.key} className="report-chapter report-appendix">
                  <h2>{label}{c.title}</h2>
                  <h3>行星位置與狀態</h3><OverviewTab chart={chart} topic={null} />
                  <h3>行星分數</h3><DignityTab chart={chart} />
                  <h3>赫密斯點</h3><LotsTab chart={chart} highlight={[]} readingMode={doc.mode} />
                  <h3>小限</h3><ProfectionTab chart={chart} />
                  <h3>黃道釋放</h3><ReleasingTab chart={chart} />
                </section>
              );
            }
            if (c.key === "closing") {
              return (
                <Chapter key={c.key} n={label} title={c.title} generated={c.generated} override={doc.closing || undefined}
                  placeholder="寫給客戶的結語，例如這次解盤的重點提醒、建議與祝福。" onSave={(t) => update({ closing: t ?? "" })} />
              );
            }
            if (c.key === "topics" && !doc.topics.length && doc.overrides.topics == null) {
              return (
                <section key={c.key} className="report-chapter no-print">
                  <h2>{label}{c.title}</h2>
                  <p className="muted">在「報告設定」勾選客戶關心的主題（感情、事業、財務、健康），這一章就會列出相關的解讀。</p>
                </section>
              );
            }
            return (
              <Chapter key={`${c.key}-${doc.mode}`} n={label} title={c.title} generated={c.generated} override={doc.overrides[c.key]}
                onSave={(t) => {
                  const o = { ...doc.overrides };
                  if (t == null) delete o[c.key];
                  else o[c.key] = t;
                  update({ overrides: o });
                }} />
            );
          })}
        </>
      )}
    </div>
  );
}
