"use server";

import { updateTag } from "next/cache";
import { getCurrentEditor } from "@/lib/auth";
import { SCHEDULE_TAG } from "@/lib/data/schedule";
import { SETTINGS_TAG } from "@/lib/data/settings";
import { STATS_TAG } from "@/lib/data/stats";
import { parseSettingsForm } from "@/lib/settings-form";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { message: string | null; ok?: boolean };

// 設定を保存する。表示が変わる画面(予定・成績など)のキャッシュも作り直す
function refresh() {
  updateTag(SETTINGS_TAG);
  updateTag(SCHEDULE_TAG);
  updateTag(STATS_TAG);
}

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  if (!(await getCurrentEditor())) return { message: "編集者としてログインしてください。" };
  const parsed = parseSettingsForm(formData);
  if (!parsed.ok) return { message: parsed.error };
  const v = parsed.values;
  const supabase = await createClient();
  const { error } = await supabase
    .from("team_settings")
    .update({
      team_name: v.teamName,
      video_url: v.videoUrl,
      game_minutes: v.gameMinutes,
      meet_before_minutes: v.meetBeforeMinutes,
      uniform_colors: v.uniformColors,
      schedule_weekday: v.scheduleWeekday,
      era_innings: v.eraInnings,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) return { message: `保存に失敗しました(${error.message})。` };
  refresh();
  return { message: "保存しました。", ok: true };
}

const LOGO_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

// ロゴをアップロードして差し替える(png / jpg / webp、2MB まで)
export async function uploadLogo(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  if (!(await getCurrentEditor())) return { message: "編集者としてログインしてください。" };
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { message: "画像を選んでください。" };
  const ext = LOGO_TYPES[file.type];
  if (!ext) return { message: "PNG・JPEG・WebP の画像を選んでください。" };
  if (file.size > 2 * 1024 * 1024) return { message: "画像は2MBまでにしてください。" };

  const supabase = await createClient();
  const path = `logo-${Date.now()}.${ext}`;
  const { error: upError } = await supabase.storage.from("team").upload(path, file, { contentType: file.type });
  if (upError) return { message: `アップロードに失敗しました(${upError.message})。` };
  const url = supabase.storage.from("team").getPublicUrl(path).data.publicUrl;
  const { error } = await supabase.from("team_settings").update({ logo_url: url, updated_at: new Date().toISOString() }).eq("id", true);
  if (error) return { message: `保存に失敗しました(${error.message})。` };
  refresh();
  return { message: "ロゴを変えました。", ok: true };
}

// ロゴを元(アプリの既定のロゴ)に戻す
export async function resetLogo(): Promise<SettingsState> {
  if (!(await getCurrentEditor())) return { message: "編集者としてログインしてください。" };
  const supabase = await createClient();
  const { error } = await supabase.from("team_settings").update({ logo_url: null, updated_at: new Date().toISOString() }).eq("id", true);
  if (error) return { message: `保存に失敗しました(${error.message})。` };
  refresh();
  return { message: "元のロゴに戻しました。", ok: true };
}
