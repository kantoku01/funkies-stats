import { describe, expect, test } from "vitest";
import { parseSettingsForm } from "./settings-form";

const fd = (e: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(e)) f.set(k, v);
  return f;
};
const base = { teamName: "ファンキーズ", videoUrl: "", gameMinutes: "120", meetBeforeMinutes: "50", uniformColors: "青、黒", scheduleWeekday: "0", eraInnings: "7" };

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
    });
  });
  test("範囲外は止める", () => {
    expect(parseSettingsForm(fd({ ...base, teamName: "" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, gameMinutes: "10" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, eraInnings: "12" })).ok).toBe(false);
    expect(parseSettingsForm(fd({ ...base, videoUrl: "youtube" })).ok).toBe(false);
  });
});
