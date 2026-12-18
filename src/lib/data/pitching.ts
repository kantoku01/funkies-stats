import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { matchesFilter, parseGameFilter, statsTypeIds } from "@/lib/games/type-label";
import { getGameTypes } from "./game-types";
import { resolveNumber } from "@/lib/stats";
import { byEra, sumPitching, type PitchingLineInput, type PitchingTotals } from "@/lib/stats/pitching";
import { createPublicClient } from "@/lib/supabase/public";
import { createClient } from "@/lib/supabase/server";
import { fetchAll } from "./fetch-all";
import { STATS_TAG } from "./stats";

export type GamePitchingLine = PitchingLineInput & { player_id: string; appearance_order: number };

// 試合の投手成績(誰でも閲覧)。登板順
export async function getGamePitching(gameId: string): Promise<GamePitchingLine[]> {
  "use cache: remote";
  cacheTag(STATS_TAG);
  cacheLife("hours");
  const { data, error } = await createPublicClient()
    .from("pitching_lines")
    .select("player_id, appearance_order, outs, earned_runs, decision")
    .eq("game_id", gameId)
    .order("appearance_order");
  if (error) throw new Error(error.message);
  return data;
}

// 入力画面用(ログイン中の編集者で読む)
export async function getGamePitchingForAdmin(gameId: string): Promise<GamePitchingLine[]> {
  const { data, error } = await (await createClient())
    .from("pitching_lines")
    .select("player_id, appearance_order, outs, earned_runs, decision")
    .eq("game_id", gameId)
    .order("appearance_order");
  if (error) throw new Error(error.message);
  return data;
}

export type PitcherSeasonRow = PitchingTotals & { playerId: string; name: string; number: string };

// シーズンの投手成績(誰でも閲覧)。終わった試合だけ。filterKey は打撃と同じ(all / <種類の ID> / t-<大会ID>)。成績に含めない種類は数えない
export async function getSeasonPitching(season: number, filterKey = "all"): Promise<PitcherSeasonRow[]> {
  "use cache: remote";
  cacheTag(STATS_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  const filter = parseGameFilter(filterKey);
  const [games, players, numbers, types] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("games")
        .select("id, game_type, tournament_id")
        .eq("season", season)
        .eq("status", "completed")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) => supabase.from("players").select("id, full_name, kind").order("id").range(from, to)),
    fetchAll((from, to) =>
      supabase.from("season_numbers").select("season, player_id, number").lte("season", season).order("season").order("player_id").range(from, to),
    ),
    getGameTypes(),
  ]);
  const inStats = statsTypeIds(types);
  const gameIds = games.filter((g) => inStats.has(g.game_type) && matchesFilter(g, filter)).map((g) => g.id);
  if (gameIds.length === 0) return [];
  const lines = await fetchAll((from, to) =>
    supabase
      .from("pitching_lines")
      .select("game_id, player_id, outs, earned_runs, decision")
      .in("game_id", gameIds)
      .order("game_id")
      .order("player_id")
      .range(from, to),
  );

  const byPlayer = new Map<string, PitchingLineInput[]>();
  for (const l of lines) byPlayer.set(l.player_id, [...(byPlayer.get(l.player_id) ?? []), l]);
  const playerOf = new Map(players.map((p) => [p.id, p]));
  return [...byPlayer.entries()]
    .map(([playerId, list]) => {
      const p = playerOf.get(playerId);
      return {
        playerId,
        name: p?.full_name ?? "(不明)",
        number: p?.kind === "guest" ? "助" : (resolveNumber(numbers, playerId, season) ?? ""),
        ...sumPitching(list),
      };
    })
    .sort(byEra);
}

export type PlayerPitchingGame = GamePitchingLine & { game_id: string; game_date: string; opponent: string | null };

// 選手のページ用: そのシーズンに投げた試合(新しい順)と合計
export async function getPlayerPitching(playerId: string, season: number): Promise<{ totals: PitchingTotals; games: PlayerPitchingGame[] } | null> {
  "use cache: remote";
  cacheTag(STATS_TAG);
  cacheLife("hours");

  const [{ data, error }, types] = await Promise.all([
    createPublicClient()
      .from("pitching_lines")
      .select("game_id, player_id, appearance_order, outs, earned_runs, decision, games!inner(game_date, opponent, season, status, game_type)")
      .eq("player_id", playerId)
      .eq("games.season", season)
      .eq("games.status", "completed"),
    getGameTypes(),
  ]);
  if (error) throw new Error(error.message);
  const inStats = statsTypeIds(types);
  const rows = (data ?? []).filter((l) => inStats.has(l.games.game_type));
  if (rows.length === 0) return null;
  const games = rows
    .map(({ games: g, ...l }) => ({ ...l, game_date: g.game_date, opponent: g.opponent }))
    .sort((a, b) => b.game_date.localeCompare(a.game_date));
  return { totals: sumPitching(games), games };
}
