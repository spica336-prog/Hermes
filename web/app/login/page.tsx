"use client";

import { useState } from "react";
import { api } from "@/lib/api";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.login(password);
      window.location.href = "/";
    } catch (err) {
      setError(err instanceof Error ? err.message : "登入失敗");
      setBusy(false);
    }
  }

  return (
    <div style={{ maxWidth: 360, margin: "12vh auto 0" }}>
      <h1>赫密斯占星工作台</h1>
      <form className="card" onSubmit={submit}>
        <div className="field">
          <label htmlFor="password">密碼</label>
          <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </div>
        {error && <p className="error">{error}</p>}
        <button className="primary" type="submit" disabled={busy || !password}>登入</button>
      </form>
    </div>
  );
}
