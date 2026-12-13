import type { TeamSettings } from "./settings";

// 設定画面の入力を確かめる。ロゴはここでは扱わない(アップロードは別)
export function parseSettingsForm(formData: FormData): { ok: true; values: Omit<TeamSettings, "logoUrl"> } | { ok: false; error: string } {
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
  return { ok: true, values: { teamName, videoUrl: videoUrl || null, gameMinutes, meetBeforeMinutes, uniformColors, scheduleWeekday, eraInnings } };
}
