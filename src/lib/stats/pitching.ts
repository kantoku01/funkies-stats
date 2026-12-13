import { formatRate, ratio } from "./ratio";

// 投手成績。防御率は 設定の基準イニング(ふつう7。草野球の試合の長さ): 自責点 × 基準イニング ÷ 投球回
export const ERA_INNINGS = 7;

export type PitchingDecision = "win" | "loss" | "save";

// 1試合1人分(DB の pitching_lines の1行)
export type PitchingLineInput = { outs: number; earned_runs: number; decision: PitchingDecision | null };

export type PitchingTotals = {
  appearances: number; // 登板数
  outs: number; // 投球回(アウト数)
  earnedRuns: number;
  wins: number;
  losses: number;
  saves: number;
};

export function sumPitching(lines: PitchingLineInput[]): PitchingTotals {
  return lines.reduce<PitchingTotals>(
    (t, l) => ({
      appearances: t.appearances + 1,
      outs: t.outs + l.outs,
      earnedRuns: t.earnedRuns + l.earned_runs,
      wins: t.wins + (l.decision === "win" ? 1 : 0),
      losses: t.losses + (l.decision === "loss" ? 1 : 0),
      saves: t.saves + (l.decision === "save" ? 1 : 0),
    }),
    { appearances: 0, outs: 0, earnedRuns: 0, wins: 0, losses: 0, saves: 0 },
  );
}

// 投球回の表示: 11アウト → "3 2/3"、9 → "3"、1 → "0 1/3"
export function formatInnings(outs: number): string {
  const whole = Math.floor(outs / 3);
  const rest = outs % 3;
  return rest === 0 ? String(whole) : `${whole} ${rest}/3`;
}

// 防御率(並べ替え用の数値)。投球回0は、自責点があれば無限大、なければ null(表示は「−」)
export function eraValue(t: Pick<PitchingTotals, "outs" | "earnedRuns">, innings = ERA_INNINGS): number | null {
  if (t.outs === 0) return t.earnedRuns > 0 ? Number.POSITIVE_INFINITY : null;
  return (t.earnedRuns * innings * 3) / t.outs;
}

// 防御率の表示: 小数第2位まで四捨五入(整数演算で誤差なし)。"2.33" / "0.00" / "∞" / "−"
export function formatEra(t: Pick<PitchingTotals, "outs" | "earnedRuns">, innings = ERA_INNINGS): string {
  if (t.outs === 0) return t.earnedRuns > 0 ? "∞" : "−";
  const num = t.earnedRuns * innings * 3 * 100;
  const hundredths = Math.floor((num * 2 + t.outs) / (2 * t.outs));
  return `${Math.floor(hundredths / 100)}.${String(hundredths % 100).padStart(2, "0")}`;
}

// 勝率: 勝ち ÷ (勝ち + 負け)。勝ち負けがなければ「−」
export function formatWinPct(t: Pick<PitchingTotals, "wins" | "losses">): string {
  return t.wins + t.losses === 0 ? "−" : formatRate(ratio(t.wins, t.wins + t.losses));
}

// 「2勝1敗1S」(セーブがなければ省く)
export function formatRecord(t: Pick<PitchingTotals, "wins" | "losses" | "saves">): string {
  return `${t.wins}勝${t.losses}敗${t.saves > 0 ? `${t.saves}S` : ""}`;
}

// 一覧の並び: 防御率の良い順(投球回0は最後)、同じなら投球回の多い順
export function byEra(a: PitchingTotals, b: PitchingTotals): number {
  const x = eraValue(a);
  const y = eraValue(b);
  if (x === null || y === null) return x === null ? (y === null ? b.outs - a.outs : 1) : -1;
  return x - y || b.outs - a.outs;
}

export const DECISION_LABEL: Record<PitchingDecision, string> = { win: "勝", loss: "負", save: "S" };
