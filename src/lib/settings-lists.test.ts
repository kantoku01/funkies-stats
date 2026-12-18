import { describe, expect, test } from "vitest";
import { parseCostItemRows, parseGameTypeRows } from "./settings-lists";

describe("試合の種類の一覧", () => {
  test("並びのまま読む。id がない行は新しい行", () => {
    const r = parseGameTypeRows(
      JSON.stringify([
        { id: "official", name: " 公式戦 ", hasTournament: true },
        { id: "open", name: "練習試合", inStats: false },
        { name: "カップ戦", hidden: true },
      ]),
    );
    expect(r).toEqual({
      ok: true,
      rows: [
        { id: "official", name: "公式戦", hasTournament: true, inStats: true, hidden: false },
        { id: "open", name: "練習試合", hasTournament: false, inStats: false, hidden: false },
        { id: null, name: "カップ戦", hasTournament: false, inStats: true, hidden: true },
      ],
    });
  });
  test("名前なし・同じ名前・全部非表示は止める", () => {
    expect(parseGameTypeRows(JSON.stringify([{ name: "" }])).ok).toBe(false);
    expect(parseGameTypeRows(JSON.stringify([{ name: "A" }, { name: "A" }])).ok).toBe(false);
    expect(parseGameTypeRows(JSON.stringify([{ name: "A", hidden: true }])).ok).toBe(false);
    expect(parseGameTypeRows("not json").ok).toBe(false);
  });
});

describe("当日のお金の項目の一覧", () => {
  test("払う / 受け取る", () => {
    const r = parseCostItemRows(JSON.stringify([{ id: "ground", name: "グラウンド代" }, { name: "参加費", direction: "receive" }]));
    expect(r.ok && r.rows.map((x) => x.direction)).toEqual(["pay", "receive"]);
  });
});
