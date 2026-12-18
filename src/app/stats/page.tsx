import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { toRow, toTeamRow } from "@/components/leaderboard/build-rows";
import type { LeaderboardGroup } from "@/components/leaderboard/columns";
import { LeaderboardTable } from "@/components/leaderboard/leaderboard-table";
import { filterSummary, GameFilterTabs } from "@/components/game-filter-tabs";
import { SeasonTabs } from "@/components/season-tabs";
import { getSeasonPitching } from "@/lib/data/pitching";
import { getTeamSettings } from "@/lib/data/settings";
import { getSeasons, getSeasonStats, getSeasonTournaments } from "@/lib/data/stats";
import { parseGameFilter } from "@/lib/games/type-label";
import { formatQualifyingPa } from "@/lib/stats";
import { getGameTypes } from "@/lib/data/game-types";
import { formatEra, formatInnings, formatRecord, formatWinPct } from "@/lib/stats/pitching";

export const metadata: Metadata = { title: "成績一覧" };

export default function StatsPage({ searchParams }: PageProps<"/stats">) {
  return (
    <Suspense fallback={<p className="text-slate-500">成績を読み込み中…</p>}>
      <SeasonStatsView searchParams={searchParams} />
    </Suspense>
  );
}

function parseSeason(value: string | string[] | undefined, seasons: number[]): number | null {
  const n = Number(Array.isArray(value) ? value[0] : value);
  if (seasons.includes(n)) return n;
  // 既定: 試合が1つでも登録された最新のシーズン
  return seasons[0] ?? null;
}

function formatAsOf(date: string | null): string | null {
  if (!date) return null;
  const [, m, d] = date.split("-").map(Number);
  return `${m}/${d}時点`;
}

async function SeasonStatsView({ searchParams }: { searchParams: PageProps<"/stats">["searchParams"] }) {
  // 先にリクエストの値を読む(ビルド時の事前レンダリングで DB に問い合わせないように)
  const params = await searchParams;
  const seasons = await getSeasons();
  const season = parseSeason(params.season, seasons);

  if (season === null) {
    return (
      <section className="space-y-2">
        <h1 className="text-xl font-bold">成績一覧</h1>
        <p className="text-slate-600">まだ試合が登録されていません。</p>
      </section>
    );
  }

  const filter = parseGameFilter(params.type);
  const pitching = params.view === "pitching";
  const [stats, tournaments, allTypes, settings] = await Promise.all([
    getSeasonStats(season, filter.key),
    getSeasonTournaments(season),
    getGameTypes(),
    getTeamSettings(),
  ]);
  // 成績の絞り込みは「成績に含める」種類だけ
  const types = allTypes.filter((t) => t.inStats);
  // 打撃 / 投手の切り替えは、シーズンと絞り込みを保ったまま
  const viewQuery = pitching ? "&view=pitching" : "";
  const typeQuery = (key: string) => (key === "all" ? "" : `&type=${key}`) + viewQuery;
  const summary = filterSummary(filter.key, stats.team, tournaments, types);
  const groups: LeaderboardGroup[] = [
    { key: "qualified", label: null, rows: stats.qualified.map((p) => toRow(p, stats.numbers[p.playerId])) },
    { key: "unqualified", label: "規定未達", rows: stats.unqualified.map((p) => toRow(p, stats.numbers[p.playerId])) },
    { key: "guests", label: "助っ人", rows: stats.guests.map((p) => toRow(p, stats.numbers[p.playerId])) },
  ];
  const t = stats.teamBatting;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold">{season}年 成績一覧</h1>
        <SeasonTabs seasons={seasons} current={season} href={(s) => `/stats?season=${s}${filter.kind === "tournament" ? "" : typeQuery(filter.key)}`} />
      </div>


      <nav aria-label="打撃 / 投手" className="grid grid-cols-2 gap-1 rounded-md bg-slate-200 p-1 text-sm">
        {(
          [
            [false, "打撃"],
            [true, "投手"],
          ] as const
        ).map(([isPitching, label]) => (
          <Link
            key={label}
            href={`/stats?season=${season}${filter.key === "all" ? "" : `&type=${filter.key}`}${isPitching ? "&view=pitching" : ""}`}
            aria-current={pitching === isPitching ? "page" : undefined}
            className={`flex min-h-10 items-center justify-center rounded ${pitching === isPitching ? "bg-white font-bold text-brand-700 shadow-sm" : "text-slate-600"}`}
          >
            {label}
          </Link>
        ))}
      </nav>

      <GameFilterTabs current={filter.key} types={types} tournaments={tournaments} href={(k) => `/stats?season=${season}${typeQuery(k)}`} />
      {summary && (
        <p className="text-sm">
          <span className="font-bold">{summary}</span>
          <span className="ml-2 text-xs text-slate-500">(アプリで入力した試合のみ。9/13までの移行データは含みません)</span>
        </p>
      )}
      {pitching ? (
        <PitchingTable season={season} filterKey={filter.key} />
      ) : (
        <>
          <p className="flex gap-4 text-sm text-slate-600">
            {formatAsOf(stats.asOf) && <span>{formatAsOf(stats.asOf)}</span>}
            <span>規定打席 {formatQualifyingPa(stats.team.games, settings.qualifyPaTenths)}</span>
          </p>

          <LeaderboardTable groups={groups} team={toTeamRow(t, stats.team.games)} season={season} />

          <p className="text-xs text-slate-500">列の見出しをタップすると並べ替えできます。氏名をタップすると個人成績を表示します。</p>
        </>
      )}
    </section>
  );
}

// 投手成績: 投げた人だけ、防御率の良い順(防御率 = 自責点 × 基準イニング ÷ 投球回)
async function PitchingTable({ season, filterKey }: { season: number; filterKey: string }) {
  const [rows, { eraInnings }] = await Promise.all([getSeasonPitching(season, filterKey), getTeamSettings()]);
  if (rows.length === 0) return <p className="text-sm text-slate-600">投手成績はまだ入力されていません。</p>;
  return (
    <>
      <div className="overflow-x-auto rounded-md border border-slate-200 bg-white">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="whitespace-nowrap border-b border-slate-200 bg-slate-100 text-slate-600">
              <th scope="col" className="sticky left-0 z-10 min-w-28 bg-slate-100 px-2 py-2 text-left font-medium">
                選手
              </th>
              {["防御率", "登板", "投球回", "自責点", "勝敗", "勝率"].map((h) => (
                <th key={h} scope="col" className="px-2 py-2 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.playerId} className="whitespace-nowrap border-b border-slate-100">
                <th scope="row" className="sticky left-0 z-10 bg-white px-2 py-1.5 text-left font-normal">
                  <Link href={`/players/${r.playerId}?season=${season}`} className="block">
                    <span className="mr-1 inline-block w-6 text-center text-xs tabular-nums text-slate-500">{r.number}</span>
                    <span className="font-medium">{r.name}</span>
                  </Link>
                </th>
                <td className="px-2 py-1.5 text-center font-bold tabular-nums">{formatEra(r, eraInnings)}</td>
                <td className="px-2 py-1.5 text-center tabular-nums">{r.appearances}</td>
                <td className="px-2 py-1.5 text-center tabular-nums">{formatInnings(r.outs)}</td>
                <td className="px-2 py-1.5 text-center tabular-nums">{r.earnedRuns}</td>
                <td className="px-2 py-1.5 text-center tabular-nums">{formatRecord(r)}</td>
                <td className="px-2 py-1.5 text-center tabular-nums">{formatWinPct(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        防御率 = 自責点 × {eraInnings} ÷ 投球回({eraInnings}イニング基準)。アプリで入力した試合のみ。
      </p>
    </>
  );
}
