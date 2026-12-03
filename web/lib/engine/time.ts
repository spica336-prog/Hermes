// 時區換算：與 Python zoneinfo（fold=0）相同的規則。

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
      hour: "numeric", minute: "numeric", second: "numeric", era: "short",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** 某一瞬間（UTC 毫秒）在 tz 的 UTC 偏移（秒）。 */
export function zoneOffsetSeconds(tz: string, utcMs: number): number {
  const parts: Record<string, string> = {};
  for (const p of formatter(tz).formatToParts(new Date(utcMs))) parts[p.type] = p.value;
  let year = Number(parts.year);
  if (parts.era === "BC" || parts.era === "B") year = 1 - year;
  const d = new Date(0);
  d.setUTCFullYear(year, Number(parts.month) - 1, Number(parts.day));
  d.setUTCHours(Number(parts.hour), Number(parts.minute), Number(parts.second), 0);
  const whole = Math.floor(utcMs / 1000) * 1000;
  return Math.round((d.getTime() - whole) / 1000);
}

export function isValidZone(tz: string) {
  try {
    formatter(tz);
    return true;
  } catch {
    return false;
  }
}

export type ResolvedZone = { kind: "fixed"; offset: number } | { kind: "iana"; name: string };

export function resolveTimezone(tz: string, longitude: number): ResolvedZone {
  if (tz.toUpperCase() === "LMT") return { kind: "fixed", offset: Math.round(longitude * 240) };
  const m = /^UTC([+-])(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(tz.toUpperCase());
  if (m) {
    const sign = m[1] === "+" ? 1 : -1;
    return { kind: "fixed", offset: sign * (Number(m[2]) * 3600 + Number(m[3]) * 60 + Number(m[4] ?? 0)) };
  }
  if (!isValidZone(tz)) throw new Error(`無法辨識的時區：${tz}`);
  return { kind: "iana", name: tz };
}

/** 當地時間（以 UTC 欄位表示的毫秒）→ UTC 毫秒。重複或不存在的時刻取轉換前的偏移（同 fold=0）。 */
export function localToUtc(localMs: number, zone: ResolvedZone): number {
  if (zone.kind === "fixed") return localMs - zone.offset * 1000;
  const day = 86400000;
  const early = zoneOffsetSeconds(zone.name, localMs - day) * 1000;
  const late = zoneOffsetSeconds(zone.name, localMs + day) * 1000;
  if (zoneOffsetSeconds(zone.name, localMs - early) * 1000 === early) return localMs - early;
  if (zoneOffsetSeconds(zone.name, localMs - late) * 1000 === late) return localMs - late;
  return localMs - early;
}

/** "1990-05-15T14:30[:SS]" → 以 UTC 欄位表示的毫秒 */
export function parseLocal(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/.exec(s.trim());
  if (!m) throw new Error(`出生時間格式不對：${s}`);
  const [y, mo, d, h, mi] = [1, 2, 3, 4, 5].map((i) => Number(m[i]));
  const sec = Number(m[6] ?? 0);
  const frac = m[7] ? Number(`0.${m[7]}`) : 0;
  const date = new Date(0);
  date.setUTCFullYear(y, mo - 1, d);
  date.setUTCHours(h, mi, sec, 0);
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d || h > 23 || mi > 59 || sec > 59) {
    throw new Error(`出生時間不存在：${s}`);
  }
  return date.getTime() + frac * 1000;
}

export function isoLocal(ms: number): string {
  const d = new Date(ms);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  const base = `${p(d.getUTCFullYear(), 4)}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
  const us = Math.round((ms - Math.floor(ms / 1000) * 1000) * 1000);
  return us ? `${base}.${p(us, 6)}` : base;
}

export function isoDate(ms: number): string {
  return isoLocal(ms).slice(0, 10);
}

export function jdFromMs(ms: number) {
  return ms / 86400000 + 2440587.5;
}
