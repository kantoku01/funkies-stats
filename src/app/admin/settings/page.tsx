import type { Metadata } from "next";
import { getTeamSettings } from "@/lib/data/settings";
import { LogoForm, SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "設定" };

export default async function SettingsPage() {
  const settings = await getTeamSettings();
  return (
    <section className="space-y-6">
      <h1 className="text-xl font-bold">設定</h1>
      <LogoForm logoUrl={settings.logoUrl} />
      <hr className="border-slate-200" />
      <SettingsForm settings={settings} />
    </section>
  );
}
