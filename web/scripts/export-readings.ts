// 把解讀條目庫匯出成 Markdown，給占星師審閱修改。
//   npx esbuild scripts/export-readings.ts --bundle --platform=node --outfile=/tmp/er.cjs && node /tmp/er.cjs 輸出.md
import { writeFileSync } from "node:fs";
import { RULES } from "../lib/interpretations";

const GROUPS: [string, string][] = [
  ["sect", "日生／夜生"], ["asc", "上升星座"], ["fortune_spirit", "幸運點與精神點的關係"],
  ["fortune", "幸運點落宮"], ["spirit", "精神點落宮"], ["planet", "七顆行星落宮"], ["condition", "行星狀態（{p} 代表行星名稱）"],
  ["eros", "愛欲點落宮"], ["necessity", "必然點落宮"], ["courage", "勇氣點落宮"], ["victory", "勝利點落宮"], ["nemesis", "報應點落宮"],
  ["profection", "小限"], ["releasing", "黃道釋放"], ["transit", "行運"],
];

let md = `# 解讀條目庫（草稿，共 ${RULES.length} 條）\n\n`;
md += "全部由 Claude 起草，請直接在這份文件上修改文字、強度或刪除不適用的條目，改好交回後會更新進程式。\n";
md += "每條有「專業版」（給占星師看）與「客戶版」（可直接念給客戶聽）。強度修正 −2 到 +2，數字越大語氣越正面。\n\n";
md += "主星狀態修正（幸運點、精神點的條目後面會依主星狀態接上一段）見程式 lib/interpretations.ts 的 rulerModifier。\n";
for (const [prefix, title] of GROUPS) {
  const rows = RULES.filter((r) => r.id.split(".")[0] === prefix);
  if (!rows.length) continue;
  md += `\n## ${title}（${rows.length} 條）\n\n來源：${rows[0].source}\n`;
  for (const r of rows) {
    md += `\n### ${r.condition}\n\n- 條目：\`${r.id}\`　強度：${r.strength > 0 ? "+" : ""}${r.strength}\n- 專業版：${r.pro}\n- 客戶版：${r.client}\n`;
  }
}
writeFileSync(process.argv[2] ?? "readings.md", md);
console.log(RULES.length, "rules");
