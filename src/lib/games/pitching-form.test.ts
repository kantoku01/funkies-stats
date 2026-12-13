import { describe, expect, test } from "vitest";
import { parsePitchingRows } from "./pitching-form";

const A = "10000000-0000-4000-8000-000000000001";
const B = "10000000-0000-4000-8000-000000000002";
const ids = new Set([A, B]);

describe("parsePitchingRows", () => {
  test("投球回はアウト数に、登板順は並び順", () => {
    const r = parsePitchingRows(
      [
        { playerId: A, innings: "5", outs: "0", earnedRuns: "2", decision: "win" },
        { playerId: B, innings: "１", outs: "2", earnedRuns: "", decision: "save" },
      ],
      ids,
    );
    expect(r.ok && r.rows).toEqual([
      { player_id: A, appearance_order: 1, outs: 15, earned_runs: 2, decision: "win" },
      { player_id: B, appearance_order: 2, outs: 5, earned_runs: 0, decision: "save" },
    ]);
  });
  test("勝ちは1人まで、参加者以外は選べない、同じ人は2回選べない", () => {
    expect(parsePitchingRows([{ playerId: A, innings: "1", outs: "0", earnedRuns: "0", decision: "win" }, { playerId: B, innings: "1", outs: "0", earnedRuns: "0", decision: "win" }], ids).ok).toBe(false);
    expect(parsePitchingRows([{ playerId: "10000000-0000-4000-8000-000000000009", innings: "1", outs: "0", earnedRuns: "0", decision: "" }], ids).ok).toBe(false);
    expect(parsePitchingRows([{ playerId: A, innings: "1", outs: "0", earnedRuns: "0", decision: "" }, { playerId: A, innings: "1", outs: "0", earnedRuns: "0", decision: "" }], ids).ok).toBe(false);
    expect(parsePitchingRows([{ playerId: A, innings: "1", outs: "3", earnedRuns: "0", decision: "" }], ids).ok).toBe(false);
  });
});
