import type { Metadata } from "next";
import { connection } from "next/server";
import { getCostItems, getGameTypes } from "@/lib/data/game-types";
import { getTeamSettings } from "@/lib/data/settings";
import { seasonOf, todayInJapan, upcomingStartMonth } from "@/lib/season";
import { createClient } from "@/lib/supabase/server";
import { CostItemsForm, GameTypesForm } from "./list-forms";
import { LogoForm, SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "設定" };

export default async function SettingsPage() {
  await connection(); // 今日の日付で、次の年度を出す
  const supabase = await createClient();
  const [settings, types, items, games, costs] = await Promise.all([
    getTeamSettings(),
    getGameTypes(),
    getCostItems(),
    supabase.from("games").select("game_type"),
    supabase.from("game_costs").select("item"),
  ]);
  const today = todayInJapan(new Date());
  // 使ったことのある種類・項目(消せない・大会の有無や払う / 受け取るを変えられない)
  const usedTypes = [...new Set((games.data ?? []).map((g) => g.game_type))];
  const usedItems = [...new Set((costs.data ?? []).map((c) => c.item))];
  return (
    <section className="space-y-6">
      <h1 className="text-xl font-bold">設定</h1>
      <LogoForm logoUrl={settings.logoUrl} />
      <hr className="border-slate-200" />
      <SettingsForm
        settings={settings}
        upcomingMonth={upcomingStartMonth(settings.seasonRules, today)}
        nextSeason={seasonOf(today, settings.seasonRules) + 1}
      />
      <hr className="border-slate-200" />
      <GameTypesForm types={types} usedIds={usedTypes} />
      <hr className="border-slate-200" />
      <CostItemsForm items={items} usedIds={usedItems} />
    </section>
  );
}
