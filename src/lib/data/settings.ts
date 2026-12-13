import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_SETTINGS, type TeamSettings } from "@/lib/settings";
import { createPublicClient } from "@/lib/supabase/public";

// 設定のキャッシュタグ。設定を変えたら updateTag(SETTINGS_TAG) を呼ぶ
export const SETTINGS_TAG = "settings";

// チームの設定(誰でも閲覧)。表がまだない・行がないときは既定値
export async function getTeamSettings(): Promise<TeamSettings> {
  "use cache: remote";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");

  const { data, error } = await createPublicClient().from("team_settings").select("*").maybeSingle();
  if (error || !data) return DEFAULT_SETTINGS;
  return {
    teamName: data.team_name,
    logoUrl: data.logo_url,
    videoUrl: data.video_url,
    gameMinutes: data.game_minutes,
    meetBeforeMinutes: data.meet_before_minutes,
    uniformColors: data.uniform_colors,
    scheduleWeekday: data.schedule_weekday,
    eraInnings: data.era_innings,
  };
}
