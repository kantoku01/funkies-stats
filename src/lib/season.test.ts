import { describe, expect, it } from "vitest";
import { changeSeasonStart, currentSeason, seasonOf, seasonRange, upcomingStartMonth } from "./season";

describe("年度の区切り", () => {
  it("設定がなければ暦年", () => {
    expect(seasonOf("2026-01-01")).toBe(2026);
    expect(seasonRange(2026)).toEqual({ start: "2026-01-01", end: "2026-12-31" });
    expect(currentSeason(new Date("2026-12-31T16:00:00Z"))).toBe(2027); // 日本時間では元日
  });

  it("2026年12月に4月始まりへ変えると、2027年度から。2026年度は 2027/3 まで伸びる", () => {
    const rules = changeSeasonStart([], 4, "2026-12-18");
    expect(rules).toEqual([{ from: 2027, month: 4 }]);
    expect(seasonOf("2026-05-01", rules)).toBe(2026);
    expect(seasonOf("2027-03-31", rules)).toBe(2026);
    expect(seasonOf("2027-04-01", rules)).toBe(2027);
    expect(seasonRange(2026, rules)).toEqual({ start: "2026-01-01", end: "2027-03-31" });
    expect(seasonRange(2027, rules)).toEqual({ start: "2027-04-01", end: "2028-03-31" });
    expect(upcomingStartMonth(rules, "2026-12-18")).toBe(4);
  });

  it("始まりの月がもう過ぎていたら、その次の年度から", () => {
    const rules = [{ from: 2027, month: 4 }];
    // 2028/2 は 2027年度。1月始まりに戻すと 2028/1/1 は過ぎているので 2029年度から
    const back = changeSeasonStart(rules, 1, "2028-02-10");
    expect(back).toEqual([{ from: 2027, month: 4 }, { from: 2029, month: 1 }]);
    expect(seasonRange(2028, back)).toEqual({ start: "2028-04-01", end: "2028-12-31" });
    expect(seasonOf("2028-02-10", back)).toBe(2027);
  });

  it("同じ月を選んだら変えない。まだ始まっていない変更は上書きする", () => {
    expect(changeSeasonStart([], 1, "2026-12-18")).toEqual([]);
    const rules = changeSeasonStart([], 4, "2026-12-18");
    expect(changeSeasonStart(rules, 4, "2026-12-20")).toEqual(rules);
    expect(changeSeasonStart(rules, 1, "2026-12-20")).toEqual([]);
    expect(changeSeasonStart(rules, 9, "2026-12-20")).toEqual([{ from: 2027, month: 9 }]);
  });
});
