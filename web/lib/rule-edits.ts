// 占星師對解讀條目的修改（文字、強度、審閱狀態）。原稿留在程式裡，修改另存，隨時可還原。

import { RULES, type Rule } from "./interpretations";

export type RuleEdit = { pro?: string; client?: string; strength?: number; status?: Rule["status"]; updated_at: string };
export type RuleEdits = Record<string, RuleEdit>;

const ORIGINAL = new Map(RULES.map((r) => [r.id, { ...r }]));
let current: RuleEdits = {};

export function original(id: string) {
  return ORIGINAL.get(id);
}

/** 把修改套到 RULES（就地修改，所有用 rule() 的地方都會看到新文字）。 */
export function applyRuleEdits(edits: RuleEdits) {
  current = edits ?? {};
  for (const r of RULES) {
    const o = ORIGINAL.get(r.id)!;
    const e = current[r.id];
    r.pro = e?.pro ?? o.pro;
    r.client = e?.client ?? o.client;
    r.strength = e?.strength ?? o.strength;
    r.status = e?.status ?? o.status;
  }
}

export function currentRuleEdits() {
  return current;
}

export function isEdited(id: string) {
  const e = current[id];
  const o = ORIGINAL.get(id);
  return !!e && !!o && ((e.pro != null && e.pro !== o.pro) || (e.client != null && e.client !== o.client) || (e.strength != null && e.strength !== o.strength));
}

export function reviewedCount() {
  return RULES.filter((r) => r.status === "reviewed").length;
}

/** 合併兩份修改，同一條以較新的為準（匯入備份用）。 */
export function mergeRuleEdits(a: RuleEdits, b: RuleEdits): RuleEdits {
  const out: RuleEdits = { ...a };
  for (const [id, e] of Object.entries(b ?? {})) {
    if (!ORIGINAL.has(id)) continue;
    if (!out[id] || (e.updated_at ?? "") > (out[id].updated_at ?? "")) out[id] = e;
  }
  return out;
}

export const RULE_GROUPS: [string, string][] = [
  ["sect", "日生／夜生"], ["asc", "上升星座"], ["fortune_spirit", "幸運點與精神點的關係"],
  ["fortune", "幸運點落宮"], ["spirit", "精神點落宮"], ["planet", "七顆行星落宮"], ["condition", "行星狀態"],
  ["eros", "愛欲點落宮"], ["necessity", "必然點落宮"], ["courage", "勇氣點落宮"], ["victory", "勝利點落宮"], ["nemesis", "報應點落宮"],
  ["profection", "小限"], ["releasing", "黃道釋放"], ["transit", "行運"],
];

export const groupOf = (id: string) => id.split(".")[0];

export function rulesMarkdown() {
  const reviewed = reviewedCount();
  let md = `# 解讀條目庫（共 ${RULES.length} 條，已審 ${reviewed} 條）\n\n`;
  md += "專業版給占星師看，客戶版可直接念給客戶聽。強度修正 −2 到 +2，數字越大語氣越正面。{p} 代表行星，{t}、{m}、{h} 代表本命點、主題與宮位。\n";
  for (const [prefix, title] of RULE_GROUPS) {
    const rows = RULES.filter((r) => groupOf(r.id) === prefix);
    if (!rows.length) continue;
    md += `\n## ${title}（${rows.length} 條，已審 ${rows.filter((r) => r.status === "reviewed").length} 條）\n\n來源：${rows[0].source}\n`;
    for (const r of rows) {
      md += `\n### ${r.condition}${r.status === "reviewed" ? "（已審）" : "（草稿）"}\n\n- 條目：\`${r.id}\`　強度：${r.strength > 0 ? "+" : ""}${r.strength}${isEdited(r.id) ? "　已修改" : ""}\n- 專業版：${r.pro}\n- 客戶版：${r.client}\n`;
    }
  }
  return md;
}
