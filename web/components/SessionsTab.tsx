"use client";

import { useEffect, useState } from "react";
import { api, type SessionNote } from "@/lib/api";

function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function addMonths(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + 1, 0)).getUTCDate();
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export function followupLabel(date: string, done?: boolean) {
  if (done) return { text: "已追蹤", cls: "good" };
  const days = Math.round((Date.parse(date) - Date.parse(today())) / 86400000);
  if (days < 0) return { text: `逾期 ${-days} 天`, cls: "bad" };
  if (days === 0) return { text: "今天追蹤", cls: "bad" };
  if (days <= 30) return { text: `${days} 天後追蹤`, cls: "draft" };
  return { text: `${date} 追蹤`, cls: "" };
}

const blank = (): SessionNote => ({ id: "", date: today(), title: "", notes: "", followup: "" });

function Editor({ value, onSave, onCancel }: { value: SessionNote; onSave: (n: SessionNote) => void; onCancel: () => void }) {
  const [n, setN] = useState(value);
  const set = (patch: Partial<SessionNote>) => setN((x) => ({ ...x, ...patch }));
  return (
    <div className="card session-editor">
      <div className="grid2">
        <label className="field"><span>解盤日期</span>
          <input type="date" value={n.date} onChange={(e) => set({ date: e.target.value })} />
        </label>
        <label className="field"><span>主題</span>
          <input value={n.title} onChange={(e) => set({ title: e.target.value })} placeholder="例如：轉職、感情、年度運勢" />
        </label>
      </div>
      <label className="field"><span>筆記</span>
        <textarea value={n.notes} onChange={(e) => set({ notes: e.target.value })} rows={6}
          placeholder="客戶問了什麼、你看到的重點、給的建議、客戶的回饋…" />
      </label>
      <div className="row" style={{ gap: 8, flexWrap: "wrap", alignItems: "end" }}>
        <label className="field" style={{ margin: 0 }}><span>下次追蹤日（可空白）</span>
          <input type="date" value={n.followup ?? ""} onChange={(e) => set({ followup: e.target.value, done: false })} />
        </label>
        {[1, 3, 6, 12].map((m) => (
          <button key={m} type="button" onClick={() => set({ followup: addMonths(n.date || today(), m), done: false })}>{m} 個月後</button>
        ))}
        <span className="spacer" />
        <button onClick={onCancel}>取消</button>
        <button className="primary" disabled={!n.date} onClick={() => onSave(n)}>存檔</button>
      </div>
    </div>
  );
}

/** 解盤記錄：每次解盤的日期、主題、筆記與下次追蹤日。 */
export function SessionsTab({ clientId }: { clientId: string }) {
  const [list, setList] = useState<SessionNote[] | null>(null);
  const [editing, setEditing] = useState<SessionNote | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    api.sessions(clientId).then(setList).catch((e) => setStatus(`讀取失敗：${e.message}`));
  }, [clientId]);

  async function persist(next: SessionNote[]) {
    setStatus("儲存中…");
    try {
      await api.saveSessions(clientId, next);
      setList(next);
      setStatus("已儲存");
    } catch (e) {
      setStatus(`沒有存到：${e instanceof Error ? e.message : e}`);
    }
  }

  function save(n: SessionNote) {
    const item = { ...n, followup: n.followup || undefined, id: n.id || `${Date.now()}`, updated_at: new Date().toISOString() };
    const rest = (list ?? []).filter((x) => x.id !== item.id);
    persist([...rest, item].sort((a, b) => b.date.localeCompare(a.date)));
    setEditing(null);
  }

  if (!list) return <p className="muted">{status || "載入中…"}</p>;

  return (
    <>
      <div className="row" style={{ marginBottom: 10 }}>
        <p className="muted small" style={{ margin: 0 }}>每次解盤的重點與下次追蹤日。追蹤日會顯示在客戶列表上提醒你。</p>
        <span className="spacer" />
        <span className="muted small" aria-live="polite">{status}</span>
        {!editing && <button className="primary" onClick={() => setEditing(blank())}>＋ 新增記錄</button>}
      </div>
      {editing && !editing.id && <Editor value={editing} onSave={save} onCancel={() => setEditing(null)} />}
      {list.length === 0 && !editing && <p className="muted">還沒有記錄。解盤後按「新增記錄」寫下重點，之後回顧很方便。</p>}
      <div className="sessions">
        {list.map((s) => editing?.id === s.id ? (
          <Editor key={s.id} value={editing} onSave={save} onCancel={() => setEditing(null)} />
        ) : (
          <div key={s.id} className="session">
            <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
              <strong className="num-left">{s.date}</strong>
              <span>{s.title || <span className="muted">（未填主題）</span>}</span>
              {s.followup && (() => {
                const f = followupLabel(s.followup, s.done);
                return <span className={`tag ${f.cls}`} title={`追蹤日 ${s.followup}`}>{f.text}</span>;
              })()}
              <span className="spacer" />
              {s.followup && (
                <button className="small" onClick={() => persist(list.map((x) => x.id === s.id ? { ...x, done: !x.done, updated_at: new Date().toISOString() } : x))}>
                  {s.done ? "改回未追蹤" : "標成已追蹤"}
                </button>
              )}
              <button className="small" onClick={() => setEditing(s)}>編修</button>
              {confirmDel === s.id ? (
                <>
                  <button className="small danger" onClick={() => { persist(list.filter((x) => x.id !== s.id)); setConfirmDel(null); }}>確定刪除</button>
                  <button className="small" onClick={() => setConfirmDel(null)}>取消</button>
                </>
              ) : <button className="small" onClick={() => setConfirmDel(s.id)}>刪除</button>}
            </div>
            {s.notes && <p className="session-notes">{s.notes}</p>}
          </div>
        ))}
      </div>
    </>
  );
}
