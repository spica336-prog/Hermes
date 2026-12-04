"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { api, type Client } from "@/lib/api";
import { SIGNS, SIGN_GLYPHS, elementOf } from "@/lib/labels";
import { followupLabel } from "@/components/SessionsTab";

function tagsOf(c: Client) {
  return (c.tags ?? "").split(/[,，、\s]+/).map((t) => t.trim()).filter(Boolean);
}

function Sign({ sign }: { sign?: number | null }) {
  if (sign == null) return <span className="muted">—</span>;
  return (
    <span className="sign-chip">
      <span className="glyph" style={{ color: `var(--${elementOf(sign)})` }}>{SIGN_GLYPHS[sign]}</span> {SIGNS[sign]}
    </span>
  );
}

export default function ClientListPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [clients, setClients] = useState<Client[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      api.clients(q).then(setClients).catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(timer);
  }, [q]);

  const allTags = useMemo(() => {
    const count = new Map<string, number>();
    for (const c of clients ?? []) for (const t of tagsOf(c)) count.set(t, (count.get(t) ?? 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1]);
  }, [clients]);
  const shown = clients?.filter((c) => !tag || tagsOf(c).includes(tag));
  // 逾期或 30 天內要追蹤的客戶
  const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const due = (clients ?? []).filter((c) => c.next_followup && c.next_followup <= soon)
    .sort((a, b) => a.next_followup!.localeCompare(b.next_followup!));

  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>客戶</h1>
        {clients && <span className="muted small">共 {clients.length} 位</span>}
        <span className="spacer" />
        <Link href="/clients/new" className="button primary">＋ 新增客戶</Link>
      </div>
      <div className="row" style={{ marginBottom: 14 }}>
        <input placeholder="搜尋姓名、出生地、標籤或備註" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 360 }} />
        {allTags.length > 0 && (
          <div className="topics">
            <button className={!tag ? "active" : ""} onClick={() => setTag(null)}>全部</button>
            {allTags.map(([t, n]) => (
              <button key={t} className={tag === t ? "active" : ""} onClick={() => setTag(tag === t ? null : t)}>
                {t} <span className="muted small">{n}</span>
              </button>
            ))}
          </div>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {due.length > 0 && !q && !tag && (
        <div className="card followups">
          <strong>追蹤提醒</strong>
          <span className="muted small">逾期或 30 天內要追蹤的客戶</span>
          <ul>
            {due.map((c) => {
              const f = followupLabel(c.next_followup!);
              return (
                <li key={c.id}>
                  <Link href={`/clients/${c.id}`}>{c.name}</Link>
                  <span className={`tag ${f.cls}`}>{f.text}</span>
                  <span className="muted small">{c.next_followup}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="card table-wrap" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>姓名</th><th>出生時間</th><th>出生地</th><th>太陽</th><th>上升</th></tr>
          </thead>
          <tbody>
            {shown?.map((c) => (
              <tr key={c.id} className="clickable" onClick={() => router.push(`/clients/${c.id}`)}>
                <td>
                  <strong>{c.name}</strong>
                  {tagsOf(c).map((t) => <span key={t} className="tag">{t}</span>)}
                  {c.next_followup && c.next_followup <= soon && (
                    <span className={`tag ${followupLabel(c.next_followup).cls}`} title={`追蹤日 ${c.next_followup}`}>{followupLabel(c.next_followup).text}</span>
                  )}
                </td>
                <td className="nowrap num-left">{c.birth_local.replace("T", " ").slice(0, 16)}</td>
                <td>{c.place || <span className="muted">—</span>}</td>
                <td className="nowrap"><Sign sign={c.sun_sign} /></td>
                <td className="nowrap"><Sign sign={c.asc_sign} /></td>
              </tr>
            ))}
            {shown && shown.length === 0 && (
              <tr><td colSpan={5} className="empty">
                {q || tag ? "沒有符合的客戶" : <>還沒有客戶。<Link href="/clients/new">新增第一位客戶</Link>，輸入出生時間與出生地就能看星盤。</>}
              </td></tr>
            )}
            {!clients && !error && <tr><td colSpan={5} className="muted">載入中…</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
