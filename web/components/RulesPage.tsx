"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { api } from "@/lib/api";
import { ScoringPanel } from "@/components/ScoringPanel";
import { RULES, type Rule } from "@/lib/interpretations";
import {
  applyRuleEdits, currentRuleEdits, groupOf, isEdited, original, reviewedCount, RULE_GROUPS, rulesMarkdown, type RuleEdits,
} from "@/lib/rule-edits";

type Saving = "idle" | "saving" | "saved" | "error";

async function downloadText(filename: string, text: string, type: string) {
  const claude = (window as unknown as { claude?: { use(n: string): Promise<any> } }).claude;
  const downloads = claude?.use ? await claude.use("downloads") : null;
  if (downloads) {
    await downloads.save({ filename, data: text });
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function RuleCard({ r, onSave }: { r: Rule; onSave: (id: string, patch: Partial<Pick<Rule, "pro" | "client" | "strength" | "status">> | null) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [pro, setPro] = useState(r.pro);
  const [client, setClient] = useState(r.client);
  const [strength, setStrength] = useState(r.strength);
  const dirty = pro !== r.pro || client !== r.client || strength !== r.strength;
  const edited = isEdited(r.id);
  const o = original(r.id)!;
  return (
    <div className={`rule-card ${open ? "open" : ""}`}>
      <button className="rule-head" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className={`tag ${r.status === "reviewed" ? "good" : "draft"}`}>{r.status === "reviewed" ? "已審" : "草稿"}</span>
        {edited && <span className="tag">已修改</span>}
        <span className="rule-cond">{r.condition}</span>
        <span className="muted small rule-id">{r.id}</span>
      </button>
      {!open && <p className="rule-preview muted small">{r.client}</p>}
      {open && (
        <div className="rule-body">
          <label className="field">
            <span>專業版（給占星師看）</span>
            <textarea value={pro} onChange={(e) => setPro(e.target.value)} rows={3} />
          </label>
          <label className="field">
            <span>客戶版（可以直接念給客戶聽）</span>
            <textarea value={client} onChange={(e) => setClient(e.target.value)} rows={3} />
          </label>
          <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
            <label className="row" style={{ gap: 6, margin: 0 }}>
              <span>強度</span>
              <select value={strength} onChange={(e) => setStrength(Number(e.target.value))} style={{ width: "auto" }}>
                {[-2, -1, 0, 1, 2].map((n) => <option key={n} value={n}>{n > 0 ? `+${n}` : n}</option>)}
              </select>
            </label>
            <span className="spacer" />
            {(edited || r.status === "reviewed") && (
              <button onClick={async () => {
                await onSave(r.id, null);
                setPro(o.pro);
                setClient(o.client);
                setStrength(o.strength);
              }} title="回到 Claude 起草的原稿，狀態改回草稿">還原原稿</button>
            )}
            {r.status === "reviewed"
              ? <button onClick={() => onSave(r.id, { pro, client, strength, status: "draft" })}>改回草稿</button>
              : null}
            <button disabled={!dirty} onClick={() => onSave(r.id, { pro, client, strength })}>只存修改</button>
            <button className="primary" onClick={() => onSave(r.id, { pro, client, strength, status: "reviewed" })}>
              {dirty ? "存檔並標成已審" : r.status === "reviewed" ? "已審" : "標成已審"}
            </button>
          </div>
          {edited && (
            <details className="small muted" style={{ marginTop: 8 }}>
              <summary>看原稿</summary>
              <p>專業版：{o.pro}</p>
              <p>客戶版：{o.client}</p>
              <p>強度：{o.strength}</p>
            </details>
          )}
          <p className="muted small" style={{ marginBottom: 0 }}>來源：{r.source}</p>
        </div>
      )}
    </div>
  );
}

/** 條目庫：搜尋、分組、審閱與編修解讀條目。修改存在帳號或這個瀏覽器，原稿保留可還原。 */
export function RulesPage() {
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("all");
  const [status, setStatus] = useState<"all" | "draft" | "reviewed" | "edited">("draft");
  const [saving, setSaving] = useState<Saving>("idle");
  const [tick, setTick] = useState(0);
  const [view, setView] = useState<"rules" | "scoring">("rules");

  const rows = useMemo(() => RULES.filter((r) =>
    (group === "all" || groupOf(r.id) === group) &&
    (status === "all" || (status === "edited" ? isEdited(r.id) : r.status === status)) &&
    (!q || [r.id, r.condition, r.pro, r.client, ...r.tags].some((f) => f.includes(q)))),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [q, group, status, tick]);

  async function save(id: string, patch: Partial<Pick<Rule, "pro" | "client" | "strength" | "status">> | null) {
    const edits: RuleEdits = { ...currentRuleEdits() };
    if (patch == null) delete edits[id];
    else {
      const o = original(id)!;
      const cur = RULES.find((r) => r.id === id)!;
      const next = { ...cur, ...patch };
      edits[id] = {
        ...(next.pro !== o.pro ? { pro: next.pro } : {}),
        ...(next.client !== o.client ? { client: next.client } : {}),
        ...(next.strength !== o.strength ? { strength: next.strength } : {}),
        ...(next.status !== o.status ? { status: next.status } : {}),
        updated_at: new Date().toISOString(),
      };
      if (Object.keys(edits[id]).length === 1) delete edits[id];
    }
    setSaving("saving");
    try {
      await api.saveRuleEdits(edits);
      applyRuleEdits(edits);
      setSaving("saved");
    } catch {
      setSaving("error");
    }
    setTick((t) => t + 1);
  }

  const total = RULES.length;
  const reviewed = reviewedCount();
  const groupCount = (g: string) => {
    const xs = RULES.filter((r) => groupOf(r.id) === g);
    return `${xs.filter((r) => r.status === "reviewed").length}/${xs.length}`;
  };

  return (
    <div>
      <div className="row" style={{ marginBottom: 12 }}>
        <Link href="/" className="small">← 客戶列表</Link>
        <span className="spacer" />
        <span className="muted small" aria-live="polite">
          {saving === "saving" ? "儲存中…" : saving === "saved" ? "已儲存" : saving === "error" ? "⚠ 沒有存到，請再試一次" : ""}
        </span>
        <button onClick={() => downloadText(`赫密斯解讀條目-${new Date().toISOString().slice(0, 10)}.md`, rulesMarkdown(), "text/markdown")}>匯出 Markdown</button>
      </div>
      <div className="tabs" style={{ marginBottom: 12 }}>
        <button className={`tab ${view === "rules" ? "active" : ""}`} onClick={() => setView("rules")}>解讀條目</button>
        <button className={`tab ${view === "scoring" ? "active" : ""}`} onClick={() => setView("scoring")}>評分配分</button>
      </div>
      {view === "scoring" ? <><h1 style={{ marginBottom: 4 }}>評分配分</h1><ScoringPanel /></> : <>
      <h1 style={{ marginBottom: 4 }}>解讀條目庫</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        共 {total} 條，已審 {reviewed} 條。
        <span className="progress" aria-hidden><i style={{ width: `${(reviewed / total) * 100}%` }} /></span>
      </p>
      <p className="muted small">
        條目都是 Claude 起草的原稿。讀過、改好後按「標成已審」；客戶報告可以設定只用已審的條目。修改會存在你的帳號或這個瀏覽器，也會跟著「匯出備份」一起帶走，原稿永遠保留，可以隨時還原。
      </p>

      <div className="rule-filters">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋：條件、文字或條目代號，例如「第 10 宮」「火星」" />
        <div className="topics">
          {([["draft", "草稿"], ["reviewed", "已審"], ["edited", "已修改"], ["all", "全部"]] as const).map(([k, l]) => (
            <button key={k} className={status === k ? "active" : ""} onClick={() => setStatus(k)}>{l}</button>
          ))}
        </div>
      </div>
      <div className="topics" style={{ margin: "10px 0 14px" }}>
        <button className={group === "all" ? "active" : ""} onClick={() => setGroup("all")}>全部分類</button>
        {RULE_GROUPS.map(([g, title]) => (
          <button key={g} className={group === g ? "active" : ""} onClick={() => setGroup(g)}>
            {title} <span className="muted small">{groupCount(g)}</span>
          </button>
        ))}
      </div>

      <p className="muted small">{rows.length} 條符合。按條件展開編修。</p>
      <div className="rule-list">
        {rows.slice(0, 200).map((r) => <RuleCard key={`${r.id}-${r.status}-${isEdited(r.id)}`} r={r} onSave={save} />)}
      </div>
      {rows.length > 200 && <p className="muted small">只顯示前 200 條，請用搜尋或分類縮小範圍。</p>}
      </>}
    </div>
  );
}
