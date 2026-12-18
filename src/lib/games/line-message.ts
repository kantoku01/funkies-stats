import { formatGameDate } from "@/lib/format";
import { defaultMeetTime, formatGameTime, formatTime } from "@/lib/games/form";
import { gameTypeLabel, type GameTypeInfo } from "@/lib/games/type-label";
import { CARPOOL_SLOTS, DEFAULT_SETTINGS, type LineSection } from "@/lib/settings";
import type { CarpoolGroup } from "@/types/database";

// 試合前日に LINE で送る連絡の文面を作る。アプリに登録している試合情報を全部入れる

export type LineMessageGame = GameTypeInfo & {
  game_date: string;
  opponent: string | null;
  start_time: string | null;
  meet_time: string | null;
  venue: string | null;
  venue_map_url: string | null;
  uniform: string | null;
  bring_bases: boolean | null;
  dispatched_umpire?: boolean | null;
  memo: string | null;
};

// 参加する人(○と△)。名前はフルネーム
export type LineMessageMember = { id: string; fullName: string; kind: "regular" | "manager"; carpool: CarpoolGroup | null };

// 配車の見出し(設定のグループ名の順に A, B, …。最後に個別)
function carpoolSections(groups: string[]): [CarpoolGroup, string][] {
  return [...groups.slice(0, CARPOOL_SLOTS.length).map((name, i) => [CARPOOL_SLOTS[i], `☆配車${name}`] as [CarpoolGroup, string]), ["individual", "☆個別"]];
}

// 文面の名前は名字だけ。名字が同じ人がいれば「森(陽)」のように名前の1文字目を付ける
export function shortNames(fullNames: { id: string; fullName: string }[]): Map<string, string> {
  const split = fullNames.map((p) => {
    const [family, ...given] = p.fullName.trim().split(/[\s　]+/);
    return { id: p.id, family, given: given.join("") };
  });
  const count = new Map<string, number>();
  for (const p of split) count.set(p.family, (count.get(p.family) ?? 0) + 1);
  return new Map(
    split.map((p) => [p.id, (count.get(p.family) ?? 0) > 1 && p.given ? `${p.family}(${p.given.slice(0, 1)})` : p.family]),
  );
}

// members は背番号順など並べたい順で渡す。names は shortNames の結果(チーム全員から作ると、名字の重なりが試合ごとに変わらない)
// money は当日のお金の行(costLines の結果。なければ空)。
// times は設定(試合の長さ・集合の分・出す項目・配車グループ。なければ既定値)
export function buildLineMessage(
  g: LineMessageGame,
  members: LineMessageMember[],
  names: Map<string, string>,
  money: string[] = [],
  times: { gameMinutes?: number; meetBeforeMinutes?: number; lineSections?: LineSection[]; carpoolGroups?: string[] } = {},
): string {
  const name = (m: LineMessageMember) => names.get(m.id) ?? m.fullName;
  const title = [formatGameDate(g.game_date), gameTypeLabel(g), `vs ${g.opponent ?? "相手未定"}`].join(" ");

  const meet = g.meet_time ?? (g.start_time ? defaultMeetTime(g.start_time, times.meetBeforeMinutes) : null);
  const end = g.start_time ? formatGameTime(g.start_time, times.gameMinutes).split("〜")[1] : "";
  const schedule = g.start_time
    ? [`${formatTime(meet)} 球場集合`, `${formatTime(g.start_time)} 試合開始`, `${end} 試合終了`]
    : ["未定"];

  const shown = new Set(times.lineSections ?? DEFAULT_SETTINGS.lineSections);
  const sections = carpoolSections(times.carpoolGroups ?? DEFAULT_SETTINGS.carpoolGroups);
  const slots = new Set(sections.map(([g]) => g));
  const carpool = sections.map(([group, heading]) => {
    // 配車には選手もマネージャーも入れる。未設定の人・なくなったグループの人は個別
    const who = members
      .filter((p) => (p.carpool && slots.has(p.carpool) ? p.carpool : "individual") === group)
      .map(name);
    return [heading, ...(who.length > 0 ? who : ["なし"])].join("\n");
  });

  const blocks = [
    title,
    ["◆球場", g.venue ?? "未定", ...(g.venue_map_url ? [g.venue_map_url] : [])],
    ["◆スケジュール", ...schedule],
    ["◆ユニフォーム", g.uniform ?? "未定"],
    ...(shown.has("bases") ? [["◆ベース", g.bring_bases === null ? "未定" : g.bring_bases ? "必要" : "不要"]] : []),
    ...(shown.has("umpire") ? [["◆派遣審判", g.dispatched_umpire == null ? "未定" : g.dispatched_umpire ? "有り" : "無し"]] : []),
    ...(shown.has("money") && money.length > 0 ? [["◆当日のお金", ...money]] : []),
    ...(shown.has("carpool") ? [["◆配車", carpool.join("\n\n")]] : []),
    ...(g.memo ? [["◆メモ", g.memo]] : []),
  ];
  return blocks.map((s) => (Array.isArray(s) ? s.join("\n") : s)).join("\n\n");
}
