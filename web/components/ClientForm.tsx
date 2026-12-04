"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, type Client, type ClientIn } from "@/lib/api";
import { type City, cityLabel, searchCities } from "@/lib/cities";

const EMPTY: ClientIn = {
  name: "", birth_local: "", tz: "Asia/Taipei", latitude: 25.033, longitude: 121.5654,
  place: "", time_source: "", notes: "", tags: "",
};

const TIME_SOURCES = ["出生證明", "醫院紀錄", "家人記憶", "本人記憶", "已校正", "不確定"];
const OFFSETS = Array.from({ length: 27 }, (_, i) => i - 12).map((h) => {
  const sign = h < 0 ? "-" : "+";
  return `UTC${sign}${String(Math.abs(h)).padStart(2, "0")}:00`;
});

export function ClientForm({ initial }: { initial?: Client }) {
  const router = useRouter();
  const [form, setForm] = useState<ClientIn>({ ...EMPTY, ...initial });
  const [matches, setMatches] = useState<City[]>([]);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState<City | null>(null);
  const [zones, setZones] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.timezones().then(setZones).catch(() => setZones([]));
  }, []);

  function set<K extends keyof ClientIn>(key: K, value: ClientIn[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function onPlace(value: string) {
    set("place", value);
    setPicked(null);
    setMatches(searchCities(value));
    setActive(0);
  }

  function pick(c: City) {
    setForm((f) => ({ ...f, place: cityLabel(c), latitude: c.lat, longitude: c.lon, tz: c.tz }));
    setPicked(c);
    setMatches([]);
  }

  function onPlaceKey(e: React.KeyboardEvent) {
    if (!matches.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, matches.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); pick(matches[active]); }
    else if (e.key === "Escape") setMatches([]);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = initial ? await api.updateClient(initial.id, form) : await api.createClient(form);
      router.push(`/clients/${saved.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "儲存失敗");
      setBusy(false);
    }
  }

  const [confirmDelete, setConfirmDelete] = useState(false);

  async function remove() {
    if (!initial) return;
    // 不用 window.confirm：在部分瀏覽環境會被擋下，改成按兩次確認
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await api.deleteClient(initial.id);
    router.push("/");
  }

  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 640 }}>
      <div className="field">
        <label htmlFor="name">姓名</label>
        <input id="name" value={form.name} onChange={(e) => set("name", e.target.value)} required />
      </div>
      <div className="field place-field">
        <label htmlFor="place">出生地</label>
        <input id="place" value={form.place} onChange={(e) => onPlace(e.target.value)} onKeyDown={onPlaceKey}
          onBlur={() => setTimeout(() => setMatches([]), 150)} placeholder="輸入城市，例如：台北、斗六、London"
          autoComplete="off" role="combobox" aria-expanded={matches.length > 0} aria-controls="place-list" />
        {matches.length > 0 && (
          <ul id="place-list" className="suggest" role="listbox">
            {matches.map((c, i) => (
              <li key={`${c.en}-${c.lat}`} role="option" aria-selected={i === active} className={i === active ? "active" : ""}
                onMouseDown={(e) => { e.preventDefault(); pick(c); }} onMouseEnter={() => setActive(i)}>
                <span>{cityLabel(c)} <span className="muted">{c.en}</span></span>
                <span className="muted small">{c.lat.toFixed(2)}, {c.lon.toFixed(2)}・{c.tz}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small" style={{ margin: "4px 0 0" }}>
          {picked
            ? `已帶入 ${picked.en} 的經緯度與時區，可再手動微調。`
            : "從清單選取會自動帶入經緯度與時區；找不到的地點請手動填。"}
        </p>
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor="birth">出生時間（當地時間）</label>
          <input id="birth" type="datetime-local" value={form.birth_local}
            onChange={(e) => set("birth_local", e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="tz">時區</label>
          <input id="tz" list="tz-list" value={form.tz} onChange={(e) => set("tz", e.target.value)} required />
          <datalist id="tz-list">
            {[...OFFSETS, ...zones].map((z) => <option key={z} value={z} />)}
          </datalist>
          <p className="muted small" style={{ margin: "4px 0 0" }}>
            一般用 IANA 時區（含夏令時間）。1895 年前或無標準時的地區選 LMT（地方平時），也可直接填 UTC+08:00。
          </p>
        </div>
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor="lat">緯度（北正南負）</label>
          <input id="lat" type="number" step="0.0001" min={-90} max={90} value={form.latitude}
            onChange={(e) => set("latitude", Number(e.target.value))} required />
        </div>
        <div className="field">
          <label htmlFor="lon">經度（東正西負）</label>
          <input id="lon" type="number" step="0.0001" min={-180} max={180} value={form.longitude}
            onChange={(e) => set("longitude", Number(e.target.value))} required />
        </div>
      </div>
      <div className="field">
        <label htmlFor="source">出生時間來源</label>
        <select id="source" value={form.time_source} onChange={(e) => set("time_source", e.target.value)}>
          <option value="">未填</option>
          {TIME_SOURCES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="tags">標籤</label>
        <input id="tags" value={form.tags ?? ""} onChange={(e) => set("tags", e.target.value)} placeholder="例如：家人, 學生, 已解盤（用逗號或空白分隔）" />
      </div>
      <div className="field">
        <label htmlFor="notes">備註</label>
        <textarea id="notes" rows={4} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
      </div>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button className="primary" type="submit" disabled={busy}>{initial ? "儲存" : "建立並看星盤"}</button>
        <button type="button" onClick={() => router.back()}>取消</button>
        <span className="spacer" />
        {initial && (
          <button type="button" className="danger" onClick={remove} onBlur={() => setConfirmDelete(false)}>
            {confirmDelete ? `確定刪除「${initial.name}」？再按一次` : "刪除客戶"}
          </button>
        )}
      </div>
    </form>
  );
}
