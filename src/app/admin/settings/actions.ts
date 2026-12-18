"use server";

import { updateTag } from "next/cache";
import { getCurrentEditor } from "@/lib/auth";
import { LEDGER_TAG } from "@/lib/data/ledger";
import { SCHEDULE_TAG } from "@/lib/data/schedule";
import { getTeamSettings, SETTINGS_TAG } from "@/lib/data/settings";
import { STATS_TAG } from "@/lib/data/stats";
import { changeSeasonStart, todayInJapan } from "@/lib/season";
import { CARPOOL_SLOTS } from "@/lib/settings";
import { parseSettingsForm } from "@/lib/settings-form";
import { parseCostItemRows, parseGameTypeRows } from "@/lib/settings-lists";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { message: string | null; ok?: boolean };

// 設定を保存する。表示が変わる画面(予定・成績など)のキャッシュも作り直す
function refresh() {
  updateTag(SETTINGS_TAG);
  updateTag(SCHEDULE_TAG);
  updateTag(STATS_TAG);
  updateTag(LEDGER_TAG);
}

// 足した行の id(英小文字と数字)
// はじめからある種類・項目は消さない(経費の画面との連動などで使う)
const BUILT_IN = new Set(["official", "open", "ground", "umpire", "ground_umpire", "opponent", "other"]);
const newId = (prefix: string) => `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`;

export async function saveSettings(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  if (!(await getCurrentEditor())) return { message: "編集者としてログインしてください。" };
  const parsed = parseSettingsForm(formData);
  if (!parsed.ok) return { message: parsed.error };
  const v = parsed.values;
  const supabase = await createClient();
  const before = await getTeamSettings();
  // 年度の区切りは次の年度から変える(今の年度はそのまま)
  const seasonRules = changeSeasonStart(before.seasonRules, v.seasonStartMonth, todayInJapan(new Date()));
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
      qualify_pa_tenths: v.qualifyPaTenths,
      season_rules: seasonRules,
      line_sections: v.lineSections,
      carpool_groups: v.carpoolGroups,
      theme_color: v.themeColor,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) return { message: `保存に失敗しました(${error.message})。` };
  // 年度の区切りが変わったら、試合と入出金の年度を付け直す
  if (JSON.stringify(seasonRules) !== JSON.stringify(before.seasonRules)) {
    const { error: e } = await supabase.rpc("recompute_seasons");
    if (e) return { message: `年度の付け直しに失敗しました(${e.message})。もう一度保存してください。` };
  }
  // 減らした配車グループの人は「個別」にする
  const removed = CARPOOL_SLOTS.slice(v.carpoolGroups.length);
  if (removed.length > 0) {
    await supabase.from("players").update({ carpool_group: "individual" }).in("carpool_group", [...removed]);
  }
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

// 試合の種類を保存する。一覧から消した行は削除する(試合で使っている種類は消せないので非表示にしてもらう)
export async function saveGameTypes(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  if (!(await getCurrentEditor())) return { message: "編集者としてログインしてください。" };
  const parsed = parseGameTypeRows(String(formData.get("rows") ?? ""));
  if (!parsed.ok) return { message: parsed.error };
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("game_types").select("id");
  if (readError) return { message: `保存に失敗しました(${readError.message})。` };
  const rows = parsed.rows.map((r, i) => ({
    id: r.id ?? newId("t"),
    name: r.name,
    has_tournament: r.hasTournament,
    in_stats: r.inStats,
    hidden: r.hidden,
    sort_order: i + 1,
  }));
  const keep = new Set(rows.map((r) => r.id));
  for (const { id } of current ?? []) {
    if (keep.has(id)) continue;
    if (BUILT_IN.has(id)) return { message: "はじめからある種類は消せません。消す代わりに「非表示」にしてください。" };
    const { error } = await supabase.from("game_types").delete().eq("id", id);
    if (error) return { message: "試合で使っている種類は消せません。消す代わりに「非表示」にしてください。" };
  }
  const { error } = await supabase.from("game_types").upsert(rows);
  if (error) {
    return {
      message: error.message.includes("大会を入れるか")
        ? "試合で使っている種類は「大会・回戦を入れる」を変えられません。"
        : `保存に失敗しました(${error.message})。`,
    };
  }
  refresh();
  return { message: "保存しました。", ok: true };
}

// 当日のお金の項目を保存する。一覧から消した行は削除する(使っている項目は消せないので非表示にしてもらう)
export async function saveCostItems(_prev: SettingsState, formData: FormData): Promise<SettingsState> {
  if (!(await getCurrentEditor())) return { message: "編集者としてログインしてください。" };
  const parsed = parseCostItemRows(String(formData.get("rows") ?? ""));
  if (!parsed.ok) return { message: parsed.error };
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase.from("cost_items").select("id, direction");
  if (readError) return { message: `保存に失敗しました(${readError.message})。` };
  // 使ったことのある項目は「払う / 受け取る」を変えない(経費の記録とずれないように)
  const { data: used } = await supabase.from("game_costs").select("item");
  const usedIds = new Set((used ?? []).map((u) => u.item));
  const directionOf = new Map((current ?? []).map((c) => [c.id, c.direction]));
  for (const r of parsed.rows) {
    if (r.id && usedIds.has(r.id) && directionOf.get(r.id) !== r.direction) {
      return { message: `「${r.name}」は使ったことがあるので、払う・受け取るを変えられません。` };
    }
  }
  const rows = parsed.rows.map((r, i) => ({
    id: r.id ?? newId("c"),
    name: r.name,
    direction: r.direction,
    hidden: r.hidden,
    sort_order: i + 1,
  }));
  const keep = new Set(rows.map((r) => r.id));
  for (const { id } of current ?? []) {
    if (keep.has(id)) continue;
    if (BUILT_IN.has(id)) return { message: "はじめからある項目は消せません。消す代わりに「非表示」にしてください。" };
    const { error } = await supabase.from("cost_items").delete().eq("id", id);
    if (error) return { message: "使ったことのある項目は消せません。消す代わりに「非表示」にしてください。" };
  }
  const { error } = await supabase.from("cost_items").upsert(rows);
  if (error) return { message: `保存に失敗しました(${error.message})。` };
  refresh();
  return { message: "保存しました。", ok: true };
}
