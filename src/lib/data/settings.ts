import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_SETTINGS, LINE_SECTIONS, type LineSection, type SeasonRule, type TeamSettings } from "@/lib/settings";
import { isThemeColor } from "@/lib/theme";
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
    qualifyPaTenths: data.qualify_pa_tenths ?? DEFAULT_SETTINGS.qualifyPaTenths,
    seasonRules: parseSeasonRules(data.season_rules),
    lineSections: (data.line_sections ?? DEFAULT_SETTINGS.lineSections).filter((k): k is LineSection =>
      LINE_SECTIONS.some((s) => s.key === k),
    ),
    carpoolGroups: data.carpool_groups?.length ? data.carpool_groups : DEFAULT_SETTINGS.carpoolGroups,
    themeColor: isThemeColor(data.theme_color) ? data.theme_color : DEFAULT_SETTINGS.themeColor,
  };
}

function parseSeasonRules(json: unknown): SeasonRule[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((r) => {
    const from = Number((r as Record<string, unknown>)?.from);
    const month = Number((r as Record<string, unknown>)?.month);
    return Number.isInteger(from) && Number.isInteger(month) && month >= 1 && month <= 12 ? [{ from, month }] : [];
  });
}
