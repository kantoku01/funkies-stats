import { getTeamSettings } from "@/lib/data/settings";
import type { Metadata } from "next";
import { connection } from "next/server";
import { todayInJapan } from "@/lib/season";
import { createPlayer } from "../actions";
import { PlayerForm } from "../player-form";
import { getEditableSeasons, pickSeason, thisSeason } from "../season";

export const metadata: Metadata = { title: "選手を追加" };

export default async function NewPlayerPage({ searchParams }: PageProps<"/admin/players/new">) {
  const params = await searchParams;
  await connection(); // 今日の日付を使うので、リクエストごとに描画する
  const now = new Date();
  const season = pickSeason(params.season, await getEditableSeasons(now), await thisSeason(now));
  const settings = await getTeamSettings();

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-bold">選手を追加</h1>
      <PlayerForm
        carpoolGroups={settings.lineSections.includes("carpool") ? settings.carpoolGroups : null}
        action={createPlayer}
        season={season}
        initial={{ fullName: "", kind: "regular", joinedOn: todayInJapan(now), leftOn: "", number: "", carpoolGroup: "" }}
        inheritedNote={null}
        submitLabel="登録する"
      />
    </section>
  );
}
