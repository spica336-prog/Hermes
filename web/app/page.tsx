"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Client } from "@/lib/api";
import { SIGNS } from "@/lib/labels";

export default function ClientListPage() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [clients, setClients] = useState<Client[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      api.clients(q).then(setClients).catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(timer);
  }, [q]);

  return (
    <>
      <div className="row" style={{ marginBottom: 16 }}>
        <h1 style={{ margin: 0 }}>客戶</h1>
        <span className="spacer" />
        <Link href="/clients/new" className="button primary">＋ 新增客戶</Link>
      </div>
      <div className="field" style={{ maxWidth: 360 }}>
        <input placeholder="搜尋姓名、出生地或備註" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {error && <p className="error">{error}</p>}
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>姓名</th><th>出生時間</th><th>出生地</th><th>太陽</th><th>上升</th></tr>
          </thead>
          <tbody>
            {clients?.map((c) => (
              <tr key={c.id} className="clickable" onClick={() => router.push(`/clients/${c.id}`)}>
                <td><strong>{c.name}</strong></td>
                <td>{c.birth_local.replace("T", " ")}</td>
                <td>{c.place || <span className="muted">—</span>}</td>
                <td>{c.sun_sign != null ? SIGNS[c.sun_sign] : "—"}</td>
                <td>{c.asc_sign != null ? SIGNS[c.asc_sign] : "—"}</td>
              </tr>
            ))}
            {clients && clients.length === 0 && (
              <tr><td colSpan={5} className="muted">{q ? "沒有符合的客戶" : "還沒有客戶，先新增一位吧"}</td></tr>
            )}
            {!clients && !error && <tr><td colSpan={5} className="muted">載入中…</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
