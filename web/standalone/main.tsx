import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import ClientListPage from "../app/page";
import NewClientPage from "../app/clients/new/page";
import WorkbenchPage from "../app/clients/[id]/page";
import EditClientPage from "../app/clients/[id]/edit/page";
import ReportPage from "../app/clients/[id]/report/page";
import { RulesPage } from "../components/RulesPage";
import { RuleEditsGate } from "../components/RuleEditsGate";
import { exportClients, importClients, loadSeries, onSeriesProgress, store } from "./local-api";
import { RouteContext, useHashRoute } from "./shims/router";
import { applySavedTheme, ThemeToggle } from "../components/ThemeToggle";

type Claude = { use(name: string): Promise<any> };

function StatusBar() {
  const [p, setP] = useState({ loaded: 0, total: 0, done: false } as { loaded: number; total: number; done: boolean; error?: string });
  const [kind, setKind] = useState<"cloud" | "local" | null>(null);
  const [msg, setMsg] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => onSeriesProgress(setP), []);
  useEffect(() => {
    loadSeries().catch(() => {});
    store().then((s) => setKind(s.kind));
  }, []);

  async function doExport() {
    setMsg("");
    const text = await exportClients();
    const claude = (window as unknown as { claude?: Claude }).claude;
    const downloads = claude?.use ? await claude.use("downloads") : null;
    const filename = `赫密斯客戶備份-${new Date().toISOString().slice(0, 10)}.json`;
    if (!downloads) {
      // 離線版：一般瀏覽器下載
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMsg("已匯出備份");
      return;
    }
    try {
      await downloads.save({ filename, data: text });
      setMsg("已匯出備份");
    } catch (e: any) {
      setMsg(e?.code === "cancelled" ? "" : "匯出沒有完成");
    }
  }

  async function doImport(file: File) {
    setMsg("");
    try {
      const n = await importClients(await file.text());
      setMsg(`已匯入 ${n} 位客戶`);
      window.dispatchEvent(new Event("hermes:data-changed"));
    } catch (e) {
      setMsg(`匯入失敗：${e instanceof Error ? e.message : e}`);
    }
  }

  const pct = p.total ? Math.round((p.loaded / p.total) * 100) : 0;
  return (
    <header className="topbar">
      <span className="row" style={{ gap: 14 }}>
        <a href="#" className="brand">赫密斯占星工作台</a>
        <a href="#rules" className="small">條目庫</a>
      </span>
      <div className="row small" style={{ gap: 8 }}>
        {p.error ? <span className="error">{p.error}</span>
          : !p.done && <span className="muted">星曆資料載入中 {pct}%</span>}
        {kind === "local" && <span className="tag bad" title="換電腦、換瀏覽器或清除瀏覽資料就看不到，請定期匯出備份">資料存在這台電腦的瀏覽器</span>}
        {kind === "cloud" && <span className="tag good" title="存在你的 Claude 帳號，只有你看得到">已同步到你的帳號</span>}
        {msg && <span className="muted">{msg}</span>}
        <ThemeToggle />
        <button onClick={doExport}>匯出備份</button>
        <button onClick={() => fileRef.current?.click()}>匯入</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden
          onChange={(e) => { const f = e.target.files?.[0]; if (f) doImport(f); e.target.value = ""; }} />
      </div>
    </header>
  );
}

function App() {
  const route = useHashRoute();
  // 匯入資料後重新載入目前畫面
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const on = () => setVersion((v) => v + 1);
    window.addEventListener("hermes:data-changed", on);
    return () => window.removeEventListener("hermes:data-changed", on);
  }, []);
  const key = `${route.name}-${route.id ?? ""}-${version}`;
  return (
    <RouteContext.Provider value={route}>
      <StatusBar />
      <main className="page" key={key}>
        <RuleEditsGate>
        {route.name === "list" && <ClientListPage />}
        {route.name === "rules" && <RulesPage />}
        {route.name === "new" && <NewClientPage />}
        {route.name === "client" && <WorkbenchPage />}
        {route.name === "edit" && <EditClientPage />}
        {route.name === "report" && <ReportPage />}
        </RuleEditsGate>
      </main>
      <footer className="page muted small no-print" style={{ paddingTop: 0 }}>
        計算：JPL DE440s 星曆（1850–2149 年），整宮制，回歸黃道。城市資料：GeoNames（CC BY 4.0）。
      </footer>
    </RouteContext.Provider>
  );
}

applySavedTheme();
createRoot(document.getElementById("root")!).render(<App />);
