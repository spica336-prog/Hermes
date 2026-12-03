// 產生獨立網頁版：dist-standalone/index.html（含程式與樣式）＋ hermes-series.b64.txt（星曆擬合檔，base64）
//   node scripts/build-standalone.mjs path/to/hermes-series.bin
//   node scripts/build-standalone.mjs path/to/hermes-series.bin --offline
//     → dist-offline/赫密斯占星工作台.html：單一檔案，星曆內嵌，直接用瀏覽器打開，不需網路
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const offline = process.argv.includes("--offline");
const seriesPath = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? resolve(root, "../calc/tools/hermes-series.bin");
const out = resolve(root, offline ? "dist-offline" : "dist-standalone");
mkdirSync(out, { recursive: true });

const result = await build({
  entryPoints: [resolve(root, "standalone/main.tsx")],
  bundle: true, minify: true, write: false, format: "iife", target: "es2020", jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "warning",
  logOverride: { "unsupported-directive": "silent" },
  alias: {
    "@/lib/api": resolve(root, "standalone/local-api.ts"),
    "next/link": resolve(root, "standalone/shims/link.tsx"),
    "next/navigation": resolve(root, "standalone/shims/navigation.ts"),
    "@": root,
  },
});
const js = result.outputFiles[0].text.replace(/<\/script/gi, "<\\/script");

let css = readFileSync(resolve(root, "app/globals.css"), "utf8");
// 深色模式：同時支援系統設定與 Claude 頁面的明暗切換
const dark = /@media \(prefers-color-scheme: dark\) \{\s*:root \{([\s\S]*?)\}\s*\}/.exec(css);
css = css.replace(dark[0],
  `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {${dark[1]} color-scheme: dark; } }\n` +
  `:root[data-theme="dark"] {${dark[1]} color-scheme: dark; }`);
css += `
body { color: var(--ink); }
.page, .topbar { padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
.topbar { flex-wrap: wrap; gap: 8px; }
.brand:hover { text-decoration: none; }
`;

const html = `<title>赫密斯占星工作台</title>
<meta name="claude:viewport-fit-sides" content="cover">
<style>${css}</style>
<div id="root"><p style="padding:24px">赫密斯占星工作台載入中…</p></div>
<script>${js}</script>
`;
const b64 = readFileSync(seriesPath).toString("base64");
if (offline) {
  const page = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>赫密斯占星工作台</title>
<style>${css}</style>
</head>
<body>
<div id="root"><p style="padding:24px">赫密斯占星工作台載入中…</p></div>
<script type="text/plain" id="hermes-series">${b64}</script>
<script>${js}</script>
</body>
</html>
`;
  const file = resolve(out, "赫密斯占星工作台.html");
  writeFileSync(file, page);
  console.log(`${file} ${(page.length / 1048576).toFixed(1)} MB`);
} else {
  writeFileSync(resolve(out, "index.html"), html);
  writeFileSync(resolve(out, "hermes-series.b64.txt"), b64);
  console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
}
