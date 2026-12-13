import type { Metadata } from "next";
import Link from "next/link";
import { getParticipantsForAdmin } from "@/lib/data/games";
import { getGamePitchingForAdmin } from "@/lib/data/pitching";
import { getPlayersForAdmin } from "@/lib/data/players";
import { getTeamSettings } from "@/lib/data/settings";
import { formatGameDate } from "@/lib/format";
import { resolveNumber } from "@/lib/stats";
import { loadGame } from "../../load-game";
import { PitchingForm } from "./pitching-form";

export const metadata: Metadata = { title: "投手成績" };

export default async function PitchingPage({ params }: PageProps<"/admin/games/[id]/pitching">) {
  const { id } = await params;
  const [game, participants, lines, { players, numbers }, settings] = await Promise.all([
    loadGame(id),
    getParticipantsForAdmin(id),
    getGamePitchingForAdmin(id),
    getPlayersForAdmin(),
    getTeamSettings(),
  ]);

  if (participants.length === 0) {
    return (
      <section className="space-y-3">
        <h1 className="text-xl font-bold">投手成績</h1>
        <p className="text-slate-600">先に参加者を登録してください。</p>
        <Link href={`/admin/games/${id}/participants`} className="inline-flex min-h-11 items-center rounded-md bg-brand-600 px-4 font-bold text-white">
          参加者登録へ
        </Link>
      </section>
    );
  }

  const byId = new Map(players.map((p) => [p.id, p]));
  const members = participants
    .map((p) => {
      const player = byId.get(p.player_id);
      return {
        id: p.player_id,
        name: player?.full_name ?? "(不明な選手)",
        number: player?.kind === "guest" ? "助" : (resolveNumber(numbers, p.player_id, game.season) ?? ""),
      };
    })
    .sort((a, b) => (a.number === "" ? 1 : 0) - (b.number === "" ? 1 : 0) || Number(a.number) - Number(b.number) || a.name.localeCompare(b.name, "ja"));

  return (
    <section className="space-y-3">
      <p className="text-sm text-slate-500">
        <Link href={`/games/${id}`} className="text-brand-700">
          ‹ 試合
        </Link>
        <span className="ml-2">
          {formatGameDate(game.game_date)} {game.opponent ?? ""}
        </span>
      </p>
      <h1 className="text-xl font-bold">投手成績</h1>
      <PitchingForm
        gameId={id}
        members={members}
        eraInnings={settings.eraInnings}
        initial={lines.map((l) => ({
          playerId: l.player_id,
          innings: String(Math.floor(l.outs / 3)),
          outs: String(l.outs % 3),
          earnedRuns: String(l.earned_runs),
          decision: l.decision ?? "",
        }))}
      />
    </section>
  );
}
