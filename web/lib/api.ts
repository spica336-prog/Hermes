// 與 Python 後端溝通的型別與函式。
import type { ReportDoc } from "./report";
import type { RuleEdits } from "./rule-edits";
import { rescore } from "./scoring";

export type { ReportDoc, RuleEdits };

export type BirthData = {
  birth_local: string;
  tz: string;
  latitude: number;
  longitude: number;
};

export type ClientIn = BirthData & {
  name: string;
  place: string;
  time_source: string;
  notes: string;
  tags?: string;
};

export type Client = ClientIn & {
  id: number;
  sun_sign?: number | null;
  asc_sign?: number | null;
  next_followup?: string | null;
};

/** 一次解盤的記錄 */
export type SessionNote = {
  id: string;
  date: string;
  title: string;
  notes: string;
  followup?: string; // 下次追蹤日
  done?: boolean; // 追蹤已完成
  updated_at?: string;
};

export function nextFollowup(sessions: SessionNote[]) {
  const ds = sessions.filter((s) => s.followup && !s.done).map((s) => s.followup!).sort();
  return ds[0] ?? null;
}

export type Point = {
  name: string;
  longitude: number;
  sign: number;
  degree: number;
  house: number;
  speed: number | null;
  latitude: number | null;
};

export type ScoreItem = [string, number];

export type Dignity = {
  essential: Record<string, boolean | string>;
  in_sect: boolean;
  malefic_contrary_to_sect: boolean;
  house_strength: "angular" | "succedent" | "cadent";
  aversion_to_ascendant: boolean;
  under_beams: boolean;
  retrograde: boolean;
  received_by_domicile_lord: boolean;
  afflicted_by_contrary_malefic: boolean;
  essential_score: number;
  accidental_score: number;
  total_score: number;
  score_breakdown: ScoreItem[];
};

export type Lot = {
  longitude: number;
  sign: number;
  degree: number;
  house: number;
  formula: string;
  ruler: string;
  ruler_house: number;
  ruler_relation: string;
  ruler_witnesses: boolean;
  ruler_total_score: number | null;
};

export type Pair = {
  aspect: string;
  witnessing: boolean;
  orb?: number;
  tight?: boolean;
  applying?: boolean | null;
  reception?: Record<string, string | null>;
  overcoming?: Record<string, string | null>;
};

export type Period = {
  level: number;
  sign: number;
  start: string;
  end: string;
  loosing_of_bond: boolean;
  fortune_angle: "peak" | "peak_strongest" | null;
  sub?: Period[];
};

export type Releasing = {
  lot: string;
  periods: Period[];
  current: { level1: Period; level2: Period; level3: Period } | null;
};

export type TransitEvent = {
  type: "ingress" | "station" | "aspect" | "eclipse";
  utc: string;
  date: string;
  planet: string;
  longitude: number;
  sign: number;
  house: number;
  retrograde?: boolean;
  direction?: "retrograde" | "direct";
  aspect?: string;
  target?: string;
  kind?: "solar" | "lunar";
  near?: string[];
};

export type Transits = {
  from: string;
  to: string;
  timezone: string;
  positions: { planet: string; longitude: number; sign: number; house: number; degree: number; retrograde: boolean }[];
  events: TransitEvent[];
  months: { start: string; end: string; sign: number; house: number; lord: string; lord_house: number }[];
};

export type Analysis = {
  birth_local: string;
  timezone: string;
  birth_utc: string;
  latitude: number;
  longitude: number;
  ascendant: Point;
  midheaven: Point;
  points: Record<string, Point>;
  is_day: boolean;
  sun_altitude: number;
  warnings: string[];
  dignities: Record<string, Dignity>;
  lots: Record<string, Lot> & { fortune_spirit_relation: string; fortune_spirit_distance: number };
  relations: {
    pairs: Record<string, Pair>;
    planets: Record<string, { received_by_domicile_lord: boolean; overcome_by: string[]; enclosure: unknown }>;
  };
  timing: {
    on: string;
    profection: {
      age: number;
      house: number;
      sign: number;
      lord_of_year: string;
      lord_house: number;
      lord_total_score: number | null;
      planets_in_sign: string[];
    };
    releasing: { fortune: Releasing; spirit: Releasing };
    transits?: Transits;
  };
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    credentials: "same-origin",
  });
  if (res.status === 401 && typeof window !== "undefined" && !path.endsWith("/login")) {
    window.location.href = "/login";
  }
  if (!res.ok) {
    let detail = `錯誤 ${res.status}`;
    try {
      const body = await res.json();
      if (typeof body.detail === "string") detail = body.detail;
      else if (Array.isArray(body.detail)) detail = body.detail.map((d: { msg: string }) => d.msg).join("；");
    } catch {}
    throw new ApiError(res.status, detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  login: (password: string) => request<{ ok: boolean }>("/api/login", { method: "POST", body: JSON.stringify({ password }) }),
  logout: () => request<{ ok: boolean }>("/api/logout", { method: "POST" }),
  clients: (q = "") => request<Client[]>(`/api/clients?q=${encodeURIComponent(q)}`),
  client: (id: string | number) => request<Client>(`/api/clients/${id}`),
  createClient: (body: ClientIn) => request<Client>("/api/clients", { method: "POST", body: JSON.stringify(body) }),
  updateClient: (id: string | number, body: ClientIn) =>
    request<Client>(`/api/clients/${id}`, { method: "PUT", body: JSON.stringify(body) }),
  deleteClient: (id: string | number) => request<{ ok: boolean }>(`/api/clients/${id}`, { method: "DELETE" }),
  chart: (id: string | number, on: string) => request<Analysis>(`/api/clients/${id}/chart?on=${on}`).then(rescore),
  setting: <T,>(key: string) => request<T | null>(`/api/settings/${key}`),
  saveSetting: <T,>(key: string, value: T) => request<T>(`/api/settings/${key}`, { method: "PUT", body: JSON.stringify(value) }),
  timezones: () => request<string[]>("/api/timezones"),
  sessions: (id: string | number) => request<SessionNote[]>(`/api/clients/${id}/sessions`),
  saveSessions: (id: string | number, list: SessionNote[]) =>
    request<SessionNote[]>(`/api/clients/${id}/sessions`, { method: "PUT", body: JSON.stringify(list) }),
  ruleEdits: () => request<RuleEdits>("/api/rules"),
  saveRuleEdits: (edits: RuleEdits) => request<RuleEdits>("/api/rules", { method: "PUT", body: JSON.stringify(edits) }),
  report: (id: string | number) => request<ReportDoc | null>(`/api/clients/${id}/report`),
  saveReport: (id: string | number, doc: ReportDoc) =>
    request<ReportDoc>(`/api/clients/${id}/report`, { method: "PUT", body: JSON.stringify(doc) }),
};
