import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { matchesFilter, parseGameFilter, statsTypeIds } from "@/lib/games/type-label";
import { seasonRange } from "@/lib/season";
import { computeSeason, displayNumber, teamRecord, type SeasonStats } from "@/lib/stats";
import { createPublicClient } from "@/lib/supabase/public";
import { fetchAll } from "./fetch-all";
import { getGameTypes } from "./game-types";
import { getTeamSettings } from "./settings";

// 成績データのキャッシュタグ。試合・打席・選手などを書き換えたら updateTag(STATS_TAG) を呼ぶ
export const STATS_TAG = "stats";

// 終了した試合または初期値があるシーズン(新しい順)。予定だけのシーズンは成績の対象にしない
export async function getSeasons(): Promise<number[]> {
  "use cache: remote";
  cacheTag(STATS_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  const [games, baselines] = await Promise.all([
    fetchAll((from, to) => supabase.from("games").select("season").eq("status", "completed").order("id").range(from, to)),
    supabase.from("team_season_baselines").select("season"),
  ]);
  if (baselines.error) throw new Error(baselines.error.message);

  const seasons = new Set([...games.map((g) => g.season), ...(baselines.data ?? []).map((b) => b.season)]);
  return [...seasons].sort((a, b) => b - a);
}

export type SeasonStatsWithNumbers = SeasonStats & {
  numbers: Record<string, string>; // player_id → 表示用の背番号(助っ人は「助」)
  managers: { playerId: string; fullName: string; number: string }[]; // そのシーズンに在籍したマネージャー(成績なし)
};

// filterKey: all(全試合)/ <種類の ID> / t-<大会ID>。全試合以外は移行データ(初期値)を含めない。
// 「成績に含めない」種類の試合は数えない
export async function getSeasonStats(season: number, filterKey = "all"): Promise<SeasonStatsWithNumbers> {
  "use cache: remote";
  cacheTag(STATS_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  const unwrap = <T,>(r: { data: T | null; error: { message: string } | null }): T => {
    if (r.error) throw new Error(r.error.message);
    return r.data as T;
  };

  const filter = parseGameFilter(filterKey);
  const [allGames, players, numbers, baselines, teamBaseline, types, settings] = await Promise.all([
    fetchAll((from, to) =>
      supabase
        .from("games")
        .select("id, game_date, result, game_type, tournament_id")
        .eq("season", season)
        .eq("status", "completed")
        .order("id")
        .range(from, to),
    ),
    fetchAll((from, to) =>
      supabase.from("players").select("id, full_name, kind, joined_on, left_on").order("id").range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("season_numbers")
        .select("season, player_id, number")
        .lte("season", season)
        .order("season")
        .order("player_id")
        .range(from, to),
    ),
    supabase.from("season_baselines").select("*").eq("season", season).then(unwrap),
    supabase.from("team_season_baselines").select("*").eq("season", season).maybeSingle().then(unwrap),
    getGameTypes(),
    getTeamSettings(),
  ]);
  const inStats = statsTypeIds(types);
  const range = seasonRange(season, settings.seasonRules);

  // 終了した試合だけを数える(result があるもの)
  const games = allGames
    .filter((g) => inStats.has(g.game_type) && matchesFilter(g, filter))
    .flatMap((g) => (g.result ? [{ ...g, result: g.result }] : []));
  const gameIds = games.map((g) => g.id);
  const [participants, plateAppearances] =
    gameIds.length === 0
      ? [[], []]
      : await Promise.all([
          fetchAll((from, to) =>
            supabase
              .from("game_participants")
              .select("game_id, player_id, extra_stolen_bases")
              .in("game_id", gameIds)
              .order("game_id")
              .order("player_id")
              .range(from, to),
          ),
          fetchAll((from, to) =>
            supabase
              .from("plate_appearances")
              .select("game_id, player_id, result, rbi, stolen_bases")
              .in("game_id", gameIds)
              .order("id")
              .range(from, to),
          ),
        ]);

  const stats = computeSeason({
    season,
    range,
    qualifyPaTenths: settings.qualifyPaTenths,
    players,
    games,
    participants,
    plateAppearances,
    // 移行データは試合ごとの内訳がないので、全試合のときだけ使う
    baselines: filter.kind === "all" ? (baselines ?? []) : [],
    teamBaseline: filter.kind === "all" ? teamBaseline : null,
  });

  const shown = [...stats.qualified, ...stats.unqualified, ...stats.guests];
  const managers = players
    .filter(
      (p) =>
        p.kind === "manager" &&
        (p.joined_on ?? "") <= range.end &&
        (p.left_on === null || p.left_on >= range.start),
    )
    .map((p) => ({ playerId: p.id, fullName: p.full_name, number: displayNumber(numbers, p.id, season, p.kind) }));
  return {
    ...stats,
    numbers: Object.fromEntries(shown.map((p) => [p.playerId, displayNumber(numbers, p.playerId, season, p.kind)])),
    managers,
  };
}

export type TournamentSummary = {
  id: string;
  name: string;
  games: number;
  wins: number;
  losses: number;
  draws: number;
};

// そのシーズンの大会と、大会ごとの勝敗(大会の登録順)
export async function getSeasonTournaments(season: number): Promise<TournamentSummary[]> {
  "use cache: remote";
  cacheTag(STATS_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  const [tournaments, games] = await Promise.all([
    fetchAll((from, to) =>
      supabase.from("tournaments").select("id, name").eq("season", season).order("created_at").range(from, to),
    ),
    fetchAll((from, to) =>
      supabase
        .from("games")
        .select("tournament_id, result")
        .eq("season", season)
        .not("tournament_id", "is", null)
        .eq("status", "completed")
        .order("id")
        .range(from, to),
    ),
  ]);
  return tournaments.map((t) => {
    const r = teamRecord(
      null,
      games.flatMap((g) => (g.tournament_id === t.id && g.result ? [{ result: g.result }] : [])),
    );
    return { id: t.id, name: t.name, games: r.games, wins: r.wins, losses: r.losses, draws: r.draws };
  });
}
