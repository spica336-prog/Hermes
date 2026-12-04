// 獨立網頁版的 api：在瀏覽器內計算星盤，客戶資料存在 Claude 的私人資料庫（或本機瀏覽器）。
// 匯出的名稱與型別和 lib/api.ts 相同，打包時以它取代 "@/lib/api"。
import type { Analysis, Client, ClientIn, ReportDoc, RuleEdits, SessionNote } from "../lib/api";
import { nextFollowup } from "../lib/api";
import { mergeRuleEdits } from "../lib/rule-edits";
import { rescore } from "../lib/scoring";
import { analysis, Series } from "../lib/engine";
import { computeChart, signOf } from "../lib/engine/chart";
import { isValidZone, parseLocal } from "../lib/engine/time";

export type * from "../lib/api";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ── 星曆 ─────────────────────────────────────────────────

type Progress = { loaded: number; total: number; done: boolean; error?: string };
let progress: Progress = { loaded: 0, total: 0, done: false };
const listeners = new Set<(p: Progress) => void>();
export function onSeriesProgress(fn: (p: Progress) => void) {
  listeners.add(fn);
  fn(progress);
  return () => {
    listeners.delete(fn);
  };
}
function setProgress(p: Progress) {
  progress = p;
  listeners.forEach((fn) => fn(p));
}

function decodeBase64(text: string) {
  const bin = atob(text.replace(/\s+/g, ""));
  const buf = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  return buf;
}

let seriesPromise: Promise<Series> | null = null;
export function loadSeries(): Promise<Series> {
  seriesPromise ??= (async () => {
    try {
      // 離線版把星曆擬合檔（base64）直接內嵌在 HTML 裡
      const embedded = document.getElementById("hermes-series");
      if (embedded?.textContent) {
        const s = new Series(decodeBase64(embedded.textContent).buffer as ArrayBuffer);
        setProgress({ loaded: 1, total: 1, done: true });
        return s;
      }
      // 網頁只接受文字型的附檔，星曆擬合檔以 base64 文字存放
      const res = await fetch("hermes-series.b64.txt");
      if (!res.ok || !res.body) throw new Error(`星曆檔下載失敗（${res.status}）`);
      const total = Number(res.headers.get("Content-Length")) || 7745624;
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let loaded = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.length;
        setProgress({ loaded, total, done: false });
      }
      const text = new Uint8Array(loaded);
      let off = 0;
      for (const c of chunks) {
        text.set(c, off);
        off += c.length;
      }
      const s = new Series(decodeBase64(new TextDecoder().decode(text)).buffer as ArrayBuffer);
      setProgress({ loaded, total: loaded, done: true });
      return s;
    } catch (e) {
      seriesPromise = null;
      setProgress({ ...progress, error: e instanceof Error ? e.message : String(e) });
      throw e;
    }
  })();
  return seriesPromise;
}

// ── 客戶資料儲存 ─────────────────────────────────────────

type ClientRecord = ClientIn & { id: number; created_at: string; updated_at: string; report?: ReportDoc | null; sessions?: SessionNote[] };

interface Store {
  kind: "cloud" | "local";
  all(): Promise<ClientRecord[]>;
  put(r: ClientRecord): Promise<void>;
  remove(id: number): Promise<void>;
  getRules(): Promise<RuleEdits>;
  putRules(e: RuleEdits): Promise<void>;
  getMeta(key: string): Promise<any>;
  putMeta(key: string, value: unknown): Promise<void>;
}

const LOCAL_KEY = "hermes.clients";
const RULES_KEY = "hermes.rules";
// 條目修改在雲端資料庫裡和客戶放在同一個集合，以這個文件存放
const RULES_DOC = "meta-rules";
// 其他設定：評分配分、報告品牌
export const SETTING_KEYS = ["score_weights", "brand"] as const;

function localStore(): Store {
  const read = (): ClientRecord[] => {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY) ?? "[]");
    } catch {
      return [];
    }
  };
  const write = (rows: ClientRecord[]) => {
    try {
      localStorage.setItem(LOCAL_KEY, JSON.stringify(rows));
    } catch {
      throw new ApiError(500, "這個瀏覽器無法儲存資料（可能是無痕模式）");
    }
  };
  return {
    kind: "local",
    all: async () => read(),
    put: async (r) => write([...read().filter((x) => x.id !== r.id), r]),
    remove: async (id) => write(read().filter((x) => x.id !== id)),
    getRules: async () => {
      try {
        return JSON.parse(localStorage.getItem(RULES_KEY) ?? "{}");
      } catch {
        return {};
      }
    },
    putRules: async (e) => {
      try {
        localStorage.setItem(RULES_KEY, JSON.stringify(e));
      } catch {
        throw new ApiError(500, "這個瀏覽器無法儲存資料（可能是無痕模式）");
      }
    },
    getMeta: async (key) => {
      try {
        return JSON.parse(localStorage.getItem(`hermes.setting.${key}`) ?? "null");
      } catch {
        return null;
      }
    },
    putMeta: async (key, value) => {
      try {
        localStorage.setItem(`hermes.setting.${key}`, JSON.stringify(value));
      } catch {
        throw new ApiError(500, "這個瀏覽器無法儲存資料（可能是無痕模式或圖片太大）");
      }
    },
  };
}

type Claude = { use(name: string): Promise<any> };

async function cloudStore(): Promise<Store | null> {
  const claude = (window as unknown as { claude?: Claude }).claude;
  if (!claude?.use) return null;
  const [db, user] = await Promise.all([claude.use("db"), claude.use("user")]);
  if (!db || !user) return null;
  const uid: string | null = await user.id();
  if (!uid) return null;
  // data/users/<id>/ 只有本人讀得到，連分享對象與 Claude 都看不到
  const coll = db.collection(`data/users/${uid}`);
  const withTimeout = <T,>(p: Promise<T>) =>
    Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new ApiError(503, "資料庫沒有回應，請重新整理")), 10000))]);
  return {
    kind: "cloud",
    all: async () => (await withTimeout(coll.get() as Promise<any>)).docs.map((d: any) => d.data()).filter((r: any) => r && r.kind !== "meta") as ClientRecord[],
    put: (r) => withTimeout(coll.doc(String(r.id)).set(r as unknown as Record<string, unknown>)),
    remove: (id) => withTimeout(coll.doc(String(id)).delete()),
    getRules: async () => {
      const docs = (await withTimeout(coll.get() as Promise<any>)).docs.map((d: any) => d.data());
      const d = docs.find((r: any) => r?.kind === "meta" && r?.key === "rules");
      return d?.edits ? JSON.parse(d.edits) : {};
    },
    putRules: (e) => withTimeout(coll.doc(RULES_DOC).set({ kind: "meta", key: "rules", edits: JSON.stringify(e) })),
    getMeta: async (key) => {
      const docs = (await withTimeout(coll.get() as Promise<any>)).docs.map((d: any) => d.data());
      const d = docs.find((r: any) => r?.kind === "meta" && r?.key === `setting.${key}`);
      return d?.value ? JSON.parse(d.value) : null;
    },
    putMeta: (key, value) => withTimeout(coll.doc(`meta-setting-${key}`).set({ kind: "meta", key: `setting.${key}`, value: JSON.stringify(value) })),
  };
}

let storePromise: Promise<Store> | null = null;
export function store(): Promise<Store> {
  storePromise ??= cloudStore().catch(() => null).then((s) => s ?? localStore());
  return storePromise;
}

// ── 驗證（同後端 BirthData） ───────────────────────────────

export function normalizeTags(tags: string) {
  return [...new Set(tags.split(/[,，、\s]+/).map((t) => t.trim()).filter(Boolean))].join(", ");
}

function validate(body: ClientIn): ClientIn {
  const errors: string[] = [];
  if (!body.name?.trim()) errors.push("請填姓名");
  try {
    parseLocal(body.birth_local);
  } catch (e) {
    errors.push(e instanceof Error ? e.message : "出生時間格式不對");
  }
  const tz = body.tz?.trim() ?? "";
  if (!(tz.toUpperCase() === "LMT" || /^UTC[+-]\d{1,2}:\d{2}(:\d{2})?$/i.test(tz) || isValidZone(tz))) {
    errors.push(`無法辨識的時區：${tz}`);
  }
  if (!(body.latitude >= -90 && body.latitude <= 90)) errors.push("緯度要在 −90 到 90 之間");
  if (!(body.longitude >= -180 && body.longitude <= 180)) errors.push("經度要在 −180 到 180 之間");
  if (errors.length) throw new ApiError(422, errors.join("；"));
  return {
    name: body.name.trim(), birth_local: body.birth_local, tz, latitude: Number(body.latitude), longitude: Number(body.longitude),
    place: body.place ?? "", time_source: body.time_source ?? "", notes: body.notes ?? "", tags: normalizeTags(body.tags ?? ""),
  };
}

async function find(id: string | number) {
  const r = (await (await store()).all()).find((c) => String(c.id) === String(id));
  if (!r) throw new ApiError(404, "找不到這位客戶");
  return r;
}

function toClient(r: ClientRecord): Client {
  const { created_at, updated_at, report, sessions, ...rest } = r;
  return { ...rest, next_followup: nextFollowup(sessions ?? []) };
}


function wrap<T>(fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(422, e instanceof Error ? e.message : String(e));
  }
}

export async function exportClients() {
  const rows = await (await store()).all();
  const st = await store();
  const rule_edits = await st.getRules();
  const settings = Object.fromEntries(await Promise.all(SETTING_KEYS.map(async (k) => [k, await st.getMeta(k)])));
  return JSON.stringify({ app: "hermes", version: 1, exported_at: new Date().toISOString(), clients: rows, rule_edits, settings }, null, 2);
}

export async function importClients(text: string) {
  const data = JSON.parse(text);
  const rows: ClientRecord[] = Array.isArray(data) ? data : data.clients;
  if (!Array.isArray(rows)) throw new ApiError(422, "檔案裡沒有客戶資料");
  const s = await store();
  if (data.rule_edits && typeof data.rule_edits === "object") {
    await s.putRules(mergeRuleEdits(await s.getRules(), data.rule_edits));
  }
  if (data.settings && typeof data.settings === "object") {
    for (const k of SETTING_KEYS) if (data.settings[k] != null) await s.putMeta(k, data.settings[k]);
  }
  const existing = new Set((await s.all()).map((r) => r.id));
  let added = 0;
  for (const r of rows) {
    const clean = validate(r);
    const id = typeof r.id === "number" && !existing.has(r.id) ? r.id : Date.now() + added;
    const now = new Date().toISOString();
    await s.put({ ...clean, id, created_at: r.created_at ?? now, updated_at: r.updated_at ?? now, report: r.report ?? null, sessions: Array.isArray(r.sessions) ? r.sessions : [] });
    added += 1;
  }
  return added;
}

export const api = {
  login: async (_password: string) => ({ ok: true }),
  logout: async () => ({ ok: true }),
  clients: async (q = ""): Promise<Client[]> => {
    const rows = (await (await store()).all()).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const hit = q ? rows.filter((c) => [c.name, c.place, c.notes, c.tags ?? ""].some((f) => f?.includes(q))) : rows;
    const series = await loadSeries().catch(() => null);
    return hit.map((c) => {
      const out: Client = toClient(c);
      if (series) {
        try {
          const a = computeChart(series, c.birth_local, c.tz, c.latitude, c.longitude);
          out.sun_sign = a.points.sun.sign;
          out.asc_sign = a.ascendant.sign;
        } catch {}
      }
      return out;
    });
  },
  client: async (id: string | number) => toClient(await find(id)),
  createClient: async (body: ClientIn) => {
    const clean = validate(body);
    const now = new Date().toISOString();
    const r: ClientRecord = { ...clean, id: Date.now(), created_at: now, updated_at: now };
    await (await store()).put(r);
    return toClient(r);
  },
  updateClient: async (id: string | number, body: ClientIn) => {
    const old = await find(id);
    const r: ClientRecord = { ...validate(body), id: old.id, created_at: old.created_at, updated_at: new Date().toISOString(), report: old.report ?? null, sessions: old.sessions ?? [] };
    await (await store()).put(r);
    return toClient(r);
  },
  deleteClient: async (id: string | number) => {
    const old = await find(id);
    await (await store()).remove(old.id);
    return { ok: true };
  },
  chart: async (id: string | number, on: string): Promise<Analysis> => {
    const c = await find(id);
    const series = await loadSeries();
    return rescore(wrap(() => analysis(series, c, on) as unknown as Analysis));
  },
  report: async (id: string | number): Promise<ReportDoc | null> => (await find(id)).report ?? null,
  saveReport: async (id: string | number, doc: ReportDoc): Promise<ReportDoc> => {
    const old = await find(id);
    const saved = { ...doc, updated_at: new Date().toISOString() };
    await (await store()).put({ ...old, report: JSON.parse(JSON.stringify(saved)) });
    return saved;
  },
  sessions: async (id: string | number): Promise<SessionNote[]> => (await find(id)).sessions ?? [],
  saveSessions: async (id: string | number, list: SessionNote[]): Promise<SessionNote[]> => {
    const old = await find(id);
    await (await store()).put({ ...old, sessions: JSON.parse(JSON.stringify(list)) });
    return list;
  },
  setting: async <T,>(key: string): Promise<T | null> => (await store()).getMeta(key),
  saveSetting: async <T,>(key: string, value: T): Promise<T> => {
    await (await store()).putMeta(key, value);
    return value;
  },
  ruleEdits: async (): Promise<RuleEdits> => (await store()).getRules(),
  saveRuleEdits: async (e: RuleEdits): Promise<RuleEdits> => {
    await (await store()).putRules(e);
    return e;
  },
  timezones: async () => {
    const intl = Intl as unknown as { supportedValuesOf?: (k: string) => string[] };
    return ["LMT", ...(intl.supportedValuesOf?.("timeZone") ?? [])];
  },
};

export { signOf };
