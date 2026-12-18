import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import type { CostItemDef } from "@/lib/games/costs";
import type { GameTypeDef } from "@/lib/games/type-label";
import { createPublicClient } from "@/lib/supabase/public";
import { SETTINGS_TAG } from "./settings";

// はじめからある値(表がまだないときに使う)
const DEFAULT_GAME_TYPES: GameTypeDef[] = [
  { id: "official", name: "公式戦", hasTournament: true, inStats: true, hidden: false },
  { id: "open", name: "オープン戦", hasTournament: false, inStats: true, hidden: false },
];
const DEFAULT_COST_ITEMS: CostItemDef[] = [
  { id: "ground", name: "グラウンド代", direction: "pay", hidden: false },
  { id: "umpire", name: "審判代", direction: "pay", hidden: false },
  { id: "ground_umpire", name: "グラウンド代＋審判代", direction: "pay", hidden: false },
  { id: "opponent", name: "相手チームへ", direction: "pay", hidden: false },
  { id: "other", name: "その他", direction: "pay", hidden: true },
];

// 試合の種類(並び順。非表示も含む)
export async function getGameTypes(): Promise<GameTypeDef[]> {
  "use cache: remote";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");

  const { data, error } = await createPublicClient()
    .from("game_types")
    .select("id, name, has_tournament, in_stats, hidden")
    .order("sort_order")
    .order("created_at");
  if (error || !data || data.length === 0) return DEFAULT_GAME_TYPES;
  return data.map((t) => ({ id: t.id, name: t.name, hasTournament: t.has_tournament, inStats: t.in_stats, hidden: t.hidden }));
}

// 当日のお金の項目(並び順。非表示も含む)
export async function getCostItems(): Promise<CostItemDef[]> {
  "use cache: remote";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");

  const { data, error } = await createPublicClient()
    .from("cost_items")
    .select("id, name, direction, hidden")
    .order("sort_order")
    .order("created_at");
  if (error || !data || data.length === 0) return DEFAULT_COST_ITEMS;
  return data;
}
