"use client";

import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import { applyRuleEdits } from "@/lib/rule-edits";
import { setScoreWeights, type ScoreWeights } from "@/lib/scoring";

export const RULES_CHANGED = "hermes:rules-changed";

/** 先載入占星師對條目與評分配分的修改再顯示畫面；匯入備份後重新載入。 */
export function RuleEditsGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let alive = true;
    if (window.location.pathname === "/login") {
      setReady(true);
      return;
    }
    const load = () =>
      Promise.all([
        api.ruleEdits().then((e) => applyRuleEdits(e)).catch(() => {}),
        api.setting<ScoreWeights>("score_weights").then((w) => setScoreWeights(w)).catch(() => {}),
      ])
        .finally(() => {
          if (!alive) return;
          setReady(true);
          setVersion((v) => v + 1);
        });
    load();
    // 備份匯入可能帶來條目修改
    window.addEventListener("hermes:data-changed", load);
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener(RULES_CHANGED, bump);
    return () => {
      alive = false;
      window.removeEventListener("hermes:data-changed", load);
      window.removeEventListener(RULES_CHANGED, bump);
    };
  }, []);
  if (!ready) return <p className="muted">載入中…</p>;
  return <div key={version} style={{ display: "contents" }}>{children}</div>;
}
