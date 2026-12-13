"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { getCurrentEditor } from "@/lib/auth";
import { STATS_TAG } from "@/lib/data/stats";
import { parsePitchingRows, type PitchingRowInput } from "@/lib/games/pitching-form";
import { createClient } from "@/lib/supabase/server";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type PitchingState = { message: string | null };

// その試合の投手成績をまるごと入れ直す(並び順が登板順)
export async function savePitching(_prev: PitchingState, formData: FormData): Promise<PitchingState> {
  const gameId = String(formData.get("gameId") ?? "");
  if (!(await getCurrentEditor())) redirect(`/login?next=/admin/games/${gameId}/pitching`);
  if (!UUID.test(gameId)) return { message: "試合が見つかりません。" };
  let rows: PitchingRowInput[];
  try {
    rows = JSON.parse(String(formData.get("rows") ?? "[]"));
  } catch {
    return { message: "入力内容が正しくありません。" };
  }

  const supabase = await createClient();
  const { data: participants } = await supabase.from("game_participants").select("player_id").eq("game_id", gameId);
  const parsed = parsePitchingRows(rows, new Set((participants ?? []).map((p) => p.player_id)));
  if (!parsed.ok) return { message: parsed.error };

  const { error: delError } = await supabase.from("pitching_lines").delete().eq("game_id", gameId);
  if (delError) return { message: "保存に失敗しました。もう一度お試しください。" };
  if (parsed.rows.length > 0) {
    const { error } = await supabase.from("pitching_lines").insert(parsed.rows.map((r) => ({ game_id: gameId, ...r })));
    if (error) {
      updateTag(STATS_TAG);
      return { message: "保存に失敗しました。もう一度お試しください。" };
    }
  }
  updateTag(STATS_TAG);
  redirect(`/games/${gameId}`);
}
