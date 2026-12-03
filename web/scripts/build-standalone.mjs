// 產生獨立網頁版：dist-standalone/index.html（含程式與樣式）＋ hermes-series.b64.txt（星曆擬合檔，base64）
//   node scripts/build-standalone.mjs path/to/hermes-series.bin
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = resolve(root, "dist-standalone");
const seriesPath = process.argv[2] ?? resolve(root, "../calc/tools/hermes-series.bin");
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
writeFileSync(resolve(out, "index.html"), html);
writeFileSync(resolve(out, "hermes-series.b64.txt"), readFileSync(seriesPath).toString("base64"));
console.log(`index.html ${(html.length / 1024).toFixed(0)} KB`);
