import { describe, expect, test } from "vitest";
import { parseSettingsForm } from "./settings-form";

const fd = (e: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(e)) f.set(k, v);
  return f;
};
const base = { teamName: "ファンキーズ", videoUrl: "", gameMinutes: "120", meetBeforeMinutes: "50", uniformColors: "青、黒", scheduleWeekday: "0", eraInnings: "7", qualifyRatio: "1.2", seasonStartMonth: "1", carpoolGroups: "グループA、グループB", themeColor: "blue" };

describe("parseSettingsForm", () => {
  test("色は「、」やカンマで区切る。映像の URL は空でもよい", () => {
    const r = parseSettingsForm(fd({ ...base, uniformColors: "青, 黒、白", gameMinutes: "９０" }));
    expect(r.ok && r.values).toEqual({
      teamName: "ファンキーズ",
      videoUrl: null,
      gameMinutes: 90,
      meetBeforeMinutes: 50,
      uniformColors: ["青", "黒", "白"],
      scheduleWeekday: 0,
      eraInnings: 7,
      qualifyPaTenths: 12,
      seasonStartMonth: 1,
      lineSections: [],
      carpoolGroups: ["グループA", "グループB"],
      themeColor: "blue",
    });
  });
  test("前日 LINE の項目は決まった順。配車グループは改行でも区切れる。係数は小数第1位まで", () => {
    const f = fd({ ...base, carpoolGroups: "車1\n車2、車3", qualifyRatio: "１．０" });
    f.append("lineSections", "carpool");
    f.append("lineSections", "bases");
    f.append("lineSections", "nothing");
    const r = parseSettingsForm(f);
    expect(r.ok && [r.values.lineSections, r.values.carpoolGroups, r.values.qualifyPaTenths]).toEqual([["bases", "carpool"], ["車1", "車2", "車3"], 10]);
    expect(parseSettingsForm(fd({ ...base, qualifyRatio: "1.25" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, qualifyRatio: "0.4" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, carpoolGroups: "1、2、3、4、5、6" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, themeColor: "gold" })).ok).toBe(false);
  });
  test("範囲外は止める", () => {
    expect(parseSettingsForm(fd({ ...base, teamName: "" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, gameMinutes: "10" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, eraInnings: "12" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, videoUrl: "youtube" })).ok).toBe(false);
  });
});
