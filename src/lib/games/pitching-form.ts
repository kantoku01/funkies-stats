import type { PitchingDecision } from "@/lib/stats/pitching";

// 投手成績の入力(画面から JSON で受け取る)を確かめる
export type PitchingRowInput = { playerId: string; innings: string; outs: string; earnedRuns: string; decision: string };
export type PitchingRow = { player_id: string; appearance_order: number; outs: number; earned_runs: number; decision: PitchingDecision | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const toInt = (s: string) => {
  const t = String(s ?? "").trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  return t === "" ? 0 : /^\d+$/.test(t) ? Number(t) : NaN;
};

export function parsePitchingRows(rows: PitchingRowInput[], participantIds: Set<string>): { ok: true; rows: PitchingRow[] } | { ok: false; error: string } {
  if (!Array.isArray(rows) || rows.length > 20) return { ok: false, error: "投手は20人までです。" };
  const out: PitchingRow[] = [];
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    const n = `${i + 1}人目`;
    if (!UUID.test(r.playerId) || !participantIds.has(r.playerId)) return { ok: false, error: `${n}: 投げた人を参加者から選んでください。` };
    if (seen.has(r.playerId)) return { ok: false, error: `${n}: 同じ人が2回選ばれています。` };
    seen.add(r.playerId);
    const innings = toInt(r.innings);
    const extra = toInt(r.outs);
    if (!Number.isInteger(innings) || innings > 30) return { ok: false, error: `${n}: 投球回は0〜30回で入れてください。` };
    if (!Number.isInteger(extra) || extra > 2) return { ok: false, error: `${n}: アウトは0〜2で選んでください。` };
    const er = toInt(r.earnedRuns);
    if (!Number.isInteger(er) || er > 99) return { ok: false, error: `${n}: 自責点は0〜99で入れてください。` };
    const decision = r.decision === "win" || r.decision === "loss" || r.decision === "save" ? r.decision : null;
    out.push({ player_id: r.playerId, appearance_order: i + 1, outs: innings * 3 + extra, earned_runs: er, decision });
  }
  if (out.filter((r) => r.decision === "win").length > 1) return { ok: false, error: "勝ちは1試合に1人までです。" };
  if (out.filter((r) => r.decision === "loss").length > 1) return { ok: false, error: "負けは1試合に1人までです。" };
  return { ok: true, rows: out };
}
