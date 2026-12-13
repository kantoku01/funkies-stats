import type { MetadataRoute } from "next";
import { getTeamSettings } from "@/lib/data/settings";

// ホーム画面に追加したときのアプリ名とアイコン
export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { teamName } = await getTeamSettings();
  return {
    name: `${teamName}打撃成績`,
    short_name: teamName,
    description: `${teamName}の試合ごとの打席結果とシーズン打撃成績`,
    start_url: "/",
    display: "standalone",
    background_color: "#f8fafc",
    theme_color: "#0b63c4",
    lang: "ja",
    icons: [{ src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any" }],
  };
}
