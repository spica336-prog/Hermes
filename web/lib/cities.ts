// 出生地搜尋（離線）：GeoNames 城市資料，人口 5 萬以上的城市，以及台港澳全部聚落。
import { CITY_ROWS, COUNTRY_ZH, ZONES } from "./cities-data";

export type City = { en: string; zh: string[]; lat: number; lon: number; tz: string; cc: string; pop: number };

let cache: City[] | null = null;
function cities(): City[] {
  cache ??= CITY_ROWS.split("\n").map((row) => {
    const [en, zh, lat, lon, tz, cc, pop] = row.split("\t");
    return { en, zh: zh ? zh.split("|") : [], lat: Number(lat), lon: Number(lon), tz: ZONES[Number(tz)], cc, pop: Number(pop) };
  });
  return cache;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/臺/g, "台").replace(/\s+/g, " ");

export function searchCities(q: string, limit = 8): City[] {
  const n = norm(q).replace(/[市縣區鎮鄉]$/, "");
  if (!n) return [];
  const scored: [number, City][] = [];
  for (const c of cities()) {
    let best = 9;
    for (const name of [...c.zh, c.en.toLowerCase()]) {
      const k = norm(name);
      const s = k === n || k.replace(/[市縣區鎮鄉]$/, "") === n ? 0 : k.startsWith(n) ? 1 : k.includes(n) ? 2 : 9;
      if (s < best) best = s;
    }
    if (best < 9) scored.push([best, c]);
  }
  scored.sort((a, b) => a[0] - b[0] || b[1].pop - a[1].pop);
  return scored.slice(0, limit).map(([, c]) => c);
}

export function countryName(cc: string) {
  return COUNTRY_ZH[cc] ?? cc;
}

export function cityLabel(c: City) {
  const name = c.zh[c.zh.length - 1] ?? c.en; // 中文名以較完整的寫法顯示，例如「斗六市」
  return c.cc === "TW" ? name : `${name}，${countryName(c.cc)}`;
}
