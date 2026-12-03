// 比對瀏覽器版計算核心與 Python 版的結果。
//   npx esbuild scripts/compare-engine.ts --bundle --platform=node --outfile=/tmp/cmp.cjs && node /tmp/cmp.cjs series.bin ref.json
import { readFileSync } from "node:fs";
import { analysis, Series } from "../lib/engine";

const [seriesPath, refPath] = process.argv.slice(2);
const buf = readFileSync(seriesPath);
const series = new Series(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const ref = JSON.parse(readFileSync(refPath, "utf8"));

const TOL: [RegExp, number][] = [
  [/(longitude|degree)$/, 0.003], [/\.latitude$/, 0.06], [/speed$/, 0.0005], [/sun_altitude$/, 0.01],
  [/orb$/, 0.003], [/distance$/, 0.003],
];
const maxErr: Record<string, number> = {};
const mismatches: Record<string, string[]> = {};

function key(path: string) {
  return path.replace(/\[\d+\]/g, "[]").replace(/^\w+\./, "").replace(/points\.\w+/, "points.*").replace(/pairs\.[\w-]+/, "pairs.*")
    .replace(/(dignities|lots|planets)\.\w+/, "$1.*");
}

function cmp(a: any, b: any, path: string, ci: number) {
  if (typeof a === "number" && typeof b === "number") {
    const tol = TOL.find(([re]) => re.test(path))?.[1] ?? 0;
    let d = Math.abs(a - b);
    if (/longitude$|degree$/.test(path)) d = Math.min(d, Math.abs(360 - d), Math.abs(30 - d));
    const k = key(path);
    maxErr[k] = Math.max(maxErr[k] ?? 0, d);
    if (d > tol + 1e-9) (mismatches[k] ??= []).push(`#${ci} ${path}: ${a} vs ${b}`);
    return;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) (mismatches[key(path) + ".length"] ??= []).push(`#${ci} ${path}: ${a.length} vs ${b.length}`);
    a.forEach((x, i) => i < b.length && cmp(x, b[i], `${path}[${i}]`, ci));
    return;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) cmp(a[k], b[k], `${path}.${k}`, ci);
    return;
  }
  if (a !== b) (mismatches[key(path)] ??= []).push(`#${ci} ${path}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
}

let errors = 0;
ref.cases.forEach((c: any, i: number) => {
  const expected = ref.results[i];
  let got: any;
  try {
    got = JSON.parse(JSON.stringify(analysis(series, c, c.on)));
  } catch (e) {
    got = { error: String(e) };
  }
  if (expected.error || got.error) {
    if (!(expected.error && got.error)) { errors++; console.log(`#${i}`, c, "py:", expected.error, "js:", got.error); }
    return;
  }
  cmp(got, expected, "r", i);
});
console.log(`cases ${ref.cases.length}, error mismatches ${errors}`);
console.log("max numeric differences:");
for (const [k, v] of Object.entries(maxErr).sort()) if (v > 0) console.log(`  ${k}: ${v.toPrecision(3)}`);
const keys = Object.keys(mismatches);
console.log(keys.length ? "MISMATCHES:" : "no mismatches beyond tolerance");
for (const k of keys) console.log(`  ${k}: ${mismatches[k].length}\n    ${mismatches[k].slice(0, 4).join("\n    ")}`);
