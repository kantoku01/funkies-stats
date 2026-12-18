import { isThemeColor } from "./theme";
import { LINE_SECTIONS, type LineSection, type TeamSettings } from "./settings";

export type SettingsFormValues = Omit<TeamSettings, "logoUrl" | "seasonRules"> & { seasonStartMonth: number };

// 設定画面の入力を確かめる。ロゴはここでは扱わない(アップロードは別)
export function parseSettingsForm(formData: FormData): { ok: true; values: SettingsFormValues } | { ok: false; error: string } {
  const str = (k: string) => String(formData.get(k) ?? "").trim();
  const int = (k: string) => {
    const t = str(k).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
    return /^\d+$/.test(t) ? Number(t) : NaN;
  };
  const teamName = str("teamName");
  if (!teamName || teamName.length > 30) return { ok: false, error: "チーム名を30文字以内で入れてください。" };
  const videoUrl = str("videoUrl");
  if (videoUrl && (!/^https?:\/\/\S+$/.test(videoUrl) || videoUrl.length > 500)) {
    return { ok: false, error: "試合映像の URL は https:// で始まるものを入れてください(なければ空欄)。" };
  }
  const gameMinutes = int("gameMinutes");
  if (!(gameMinutes >= 30 && gameMinutes <= 300)) return { ok: false, error: "試合の長さは30〜300分で入れてください。" };
  const meetBeforeMinutes = int("meetBeforeMinutes");
  if (!(meetBeforeMinutes >= 0 && meetBeforeMinutes <= 180)) return { ok: false, error: "集合時間は開始の0〜180分前で入れてください。" };
  const uniformColors = [...new Set(str("uniformColors").split(/[,、，\s]+/).map((c) => c.trim()).filter(Boolean))];
  if (uniformColors.length < 1 || uniformColors.length > 6 || uniformColors.some((c) => c.length > 10)) {
    return { ok: false, error: "ユニフォームの色は「、」で区切って1〜6色(1色10文字まで)で入れてください。" };
  }
  const scheduleWeekday = int("scheduleWeekday");
  if (!(scheduleWeekday >= 0 && scheduleWeekday <= 6)) return { ok: false, error: "出欠を取る曜日を選んでください。" };
  const eraInnings = int("eraInnings");
  if (!(eraInnings >= 5 && eraInnings <= 9)) return { ok: false, error: "防御率の基準イニングは5〜9で選んでください。" };
  // 規定打席の係数は 0.5〜3.0(10倍で持つ)
  const ratio = Number(str("qualifyRatio").replace(/[０-９．]/g, (c) => (c === "．" ? "." : String.fromCharCode(c.charCodeAt(0) - 0xfee0))));
  const qualifyPaTenths = Math.round(ratio * 10);
  if (!(ratio >= 0.5 && ratio <= 3) || Math.abs(ratio * 10 - qualifyPaTenths) > 1e-9) {
    return { ok: false, error: "規定打席の係数は0.5〜3.0(小数第1位まで)で入れてください。" };
  }
  const seasonStartMonth = int("seasonStartMonth");
  if (!(seasonStartMonth >= 1 && seasonStartMonth <= 12)) return { ok: false, error: "年度の始まりの月を選んでください。" };
  const lineSections = formData
    .getAll("lineSections")
    .map(String)
    .filter((k): k is LineSection => LINE_SECTIONS.some((s) => s.key === k));
  const carpoolGroups = [...new Set(str("carpoolGroups").split(/[,、，\n]+/).map((c) => c.trim()).filter(Boolean))];
  if (carpoolGroups.length < 1 || carpoolGroups.length > 5 || carpoolGroups.some((c) => c.length > 15)) {
    return { ok: false, error: "配車グループは「、」で区切って1〜5個(1つ15文字まで)で入れてください。" };
  }
  const themeColor = str("themeColor");
  if (!isThemeColor(themeColor)) return { ok: false, error: "テーマカラーを選んでください。" };
  return {
    ok: true,
    values: {
      teamName,
      videoUrl: videoUrl || null,
      gameMinutes,
      meetBeforeMinutes,
      uniformColors,
      scheduleWeekday,
      eraInnings,
      qualifyPaTenths,
      seasonStartMonth,
      lineSections: LINE_SECTIONS.map((s) => s.key).filter((k) => lineSections.includes(k)),
      carpoolGroups,
      themeColor,
    },
  };
}
