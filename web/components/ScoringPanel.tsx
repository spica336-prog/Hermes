"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { scoreLabel } from "@/lib/labels";
import { currentScoreWeights, DEFAULT_SCORES, SCORE_GROUPS, setScoreWeights, weightOf, type ScoreWeights } from "@/lib/scoring";

/** 評分配分：調整每一項尊貴與偶然狀態的分數，所有客戶的行星分數會依新配分重算。 */
export function ScoringPanel() {
  const [draft, setDraft] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.keys(DEFAULT_SCORES).map((k) => [k, String(weightOf(k))])));
  const [status, setStatus] = useState("");

  const parsed: ScoreWeights = {};
  const bad: string[] = [];
  for (const [k, v] of Object.entries(draft)) {
    const n = Number(v);
    if (v.trim() === "" || !Number.isFinite(n) || Math.abs(n) > 99) bad.push(k);
    else if (n !== DEFAULT_SCORES[k]) parsed[k] = n;
  }
  const saved = currentScoreWeights();
  const dirty = JSON.stringify(Object.entries(parsed).sort()) !== JSON.stringify(Object.entries(saved).sort());

  async function save(w: ScoreWeights) {
    setStatus("儲存中…");
    try {
      await api.saveSetting("score_weights", w);
      setScoreWeights(w);
      setStatus("已儲存，打開客戶時會用新配分計分");
    } catch (e) {
      setStatus(`沒有存到：${e instanceof Error ? e.message : e}`);
    }
  }

  return (
    <div>
      <p className="muted small">
        預設配分依技法規格書。改了之後，所有客戶的行星分數、最強／最弱行星、幸運點與精神點主星的語氣、年主星分數都會依新配分重新計算；計分明細仍會列出每一項。
        改動 {Object.keys(parsed).length} 項。
      </p>
      <div className="scoring-grid">
        {SCORE_GROUPS.map((g) => (
          <div key={g.title} className="card">
            <h3 style={{ marginTop: 0 }}>{g.title}</h3>
            <table>
              <tbody>
                {g.keys.map((k) => {
                  const changed = draft[k] !== String(DEFAULT_SCORES[k]);
                  return (
                    <tr key={k}>
                      <td>{scoreLabel(k)}</td>
                      <td className="muted small nowrap">預設 {DEFAULT_SCORES[k] > 0 ? "+" : ""}{DEFAULT_SCORES[k]}</td>
                      <td style={{ width: 90 }}>
                        <input type="number" step="1" value={draft[k]} aria-label={`${scoreLabel(k)}的分數`}
                          className={`${changed ? "changed" : ""} ${bad.includes(k) ? "invalid" : ""}`}
                          onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <span className="muted small" aria-live="polite">{bad.length ? "有欄位不是數字（−99 到 99）" : status}</span>
        <span className="spacer" />
        <button onClick={() => { setDraft(Object.fromEntries(Object.keys(DEFAULT_SCORES).map((k) => [k, String(DEFAULT_SCORES[k])]))); save({}); }}>
          全部還原預設
        </button>
        <button className="primary" disabled={bad.length > 0 || !dirty} onClick={() => save(parsed)}>儲存配分</button>
      </div>
    </div>
  );
}
