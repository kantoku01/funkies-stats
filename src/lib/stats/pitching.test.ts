import { describe, expect, test } from "vitest";
import { byEra, formatEra, formatInnings, formatRecord, formatWinPct, sumPitching } from "./pitching";

describe("投手成績", () => {
  const t = sumPitching([
    { outs: 15, earned_runs: 2, decision: "win" }, // 5回 自責2
    { outs: 11, earned_runs: 1, decision: "loss" }, // 3回2/3 自責1
    { outs: 3, earned_runs: 0, decision: "save" },
  ]);
  test("合計", () => {
    expect(t).toEqual({ appearances: 3, outs: 29, earnedRuns: 3, wins: 1, losses: 1, saves: 1 });
  });
  test("投球回の表示", () => {
    expect(formatInnings(29)).toBe("9 2/3");
    expect(formatInnings(9)).toBe("3");
    expect(formatInnings(1)).toBe("0 1/3");
  });
  test("防御率は 自責点 × 7 ÷ 投球回(小数第2位まで)", () => {
    expect(formatEra(t)).toBe("2.17"); // 3 × 7 ÷ (29/3) = 2.172…
    expect(formatEra({ outs: 21, earnedRuns: 2 })).toBe("2.00");
    expect(formatEra({ outs: 0, earnedRuns: 0 })).toBe("−");
    expect(formatEra({ outs: 0, earnedRuns: 1 })).toBe("∞");
  });
  test("勝敗と勝率", () => {
    expect(formatRecord(t)).toBe("1勝1敗1S");
    expect(formatRecord({ wins: 2, losses: 0, saves: 0 })).toBe("2勝0敗");
    expect(formatWinPct({ wins: 2, losses: 1 })).toBe(".667");
    expect(formatWinPct({ wins: 0, losses: 0 })).toBe("−");
  });
  test("並びは防御率の良い順、投球回0は最後", () => {
    const a = sumPitching([{ outs: 21, earned_runs: 3, decision: null }]); // 3.00
    const b = sumPitching([{ outs: 21, earned_runs: 1, decision: null }]); // 1.00
    const c = sumPitching([{ outs: 0, earned_runs: 0, decision: null }]);
    expect([a, c, b].sort(byEra)).toEqual([b, a, c]);
  });
});

describe("基準イニングの設定", () => {
  test("9イニングにすると 自責点 × 9 ÷ 投球回", async () => {
    const { formatEra } = await import("./pitching");
    expect(formatEra({ outs: 21, earnedRuns: 2 }, 9)).toBe("2.57");
  });
});
