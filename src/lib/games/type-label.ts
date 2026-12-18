import type { GameStage, GameType } from "@/types/database";

// 試合の種類(設定で名前・大会の有無・成績に含めるかを変えられる)。はじめからあるのは official(公式戦)と open(オープン戦)
export type GameTypeDef = { id: string; name: string; hasTournament: boolean; inStats: boolean; hidden: boolean };
export const DEFAULT_GAME_TYPE = "open";

// 試合の行に一緒に取ってくる種類の情報(select に GAME_TYPE_EMBED を足す)
export const GAME_TYPE_EMBED = "type:game_types(name, has_tournament)";
export type GameTypeEmbed = { name: string; has_tournament: boolean } | null;

export const STAGE_LABEL: Record<GameStage, string> = { league: "予選リーグ", knockout: "決勝トーナメント" };

// 回戦の入力候補
export const ROUND_SUGGESTIONS: Record<GameStage, string[]> = {
  league: ["Aブロック 第1戦", "Aブロック 第2戦", "Bブロック 第1戦", "第1戦", "第2戦", "第3戦"],
  knockout: ["1回戦", "2回戦", "3回戦", "準々決勝", "準決勝", "決勝", "3位決定戦"],
};

export type GameTypeInfo = {
  game_type: GameType;
  stage: GameStage | null;
  round_label: string | null;
  tournament: { name: string } | null;
  type: GameTypeEmbed;
};

// 「オープン戦」/「市民大会 決勝トーナメント 1回戦」
export function gameTypeLabel(g: GameTypeInfo): string {
  const name = g.type?.name ?? "試合";
  if (!g.type?.has_tournament) return name;
  return [g.tournament?.name ?? name, g.stage ? STAGE_LABEL[g.stage] : null, g.round_label].filter(Boolean).join(" ");
}

// 予定などで種類を書き添えるか(はじめからあるオープン戦は書かない)
export const showsTypeLabel = (g: Pick<GameTypeInfo, "game_type">) => g.game_type !== DEFAULT_GAME_TYPE;

// 成績の絞り込み: all(全試合)/ <種類の ID> / t-<大会ID>
export type GameFilter = { key: string; kind: "all" | "type" | "tournament"; typeId: string | null; tournamentId: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPE_ID = /^[a-z0-9_-]{1,40}$/;

export function parseGameFilter(value: string | string[] | undefined): GameFilter {
  const v = Array.isArray(value) ? value[0] : value;
  if (v?.startsWith("t-")) {
    return UUID.test(v.slice(2)) ? { key: v, kind: "tournament", typeId: null, tournamentId: v.slice(2) } : { key: "all", kind: "all", typeId: null, tournamentId: null };
  }
  if (v && v !== "all" && TYPE_ID.test(v)) return { key: v, kind: "type", typeId: v, tournamentId: null };
  return { key: "all", kind: "all", typeId: null, tournamentId: null };
}

export function matchesFilter(g: { game_type: GameType; tournament_id: string | null }, f: GameFilter): boolean {
  if (f.kind === "all") return true;
  if (f.kind === "tournament") return g.tournament_id === f.tournamentId;
  return g.game_type === f.typeId;
}

// 成績に含める種類の ID
export const statsTypeIds = (types: GameTypeDef[]) => new Set(types.filter((t) => t.inStats).map((t) => t.id));
