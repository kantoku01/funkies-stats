import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { PullToRefresh } from "@/components/pull-to-refresh";
import { SiteHeader } from "@/components/site-header";
import { getTeamSettings } from "@/lib/data/settings";
import { themeCss, themeMainColor } from "@/lib/theme";
import "./globals.css";

// タイトルのチーム名は設定から
export async function generateMetadata(): Promise<Metadata> {
  const { teamName, logoUrl } = await getTeamSettings();
  return {
    // アイコンはアップロードしたロゴ(なければ最初のロゴ)
    icons: { icon: logoUrl ?? "/icon.png", apple: logoUrl ?? "/apple-icon.png" },
    title: {
      default: `${teamName}打撃成績`,
      template: `%s | ${teamName}打撃成績`,
    },
    description: `${teamName}の試合ごとの打席結果とシーズン打撃成績`,
    appleWebApp: { title: `${teamName}成績`, capable: true, statusBarStyle: "default" },
  };
}

// バーの色はテーマカラーから
export async function generateViewport(): Promise<Viewport> {
  const { themeColor } = await getTeamSettings();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: themeMainColor(themeColor),
  };
}

// テーマカラー(青以外を選んだときだけ、画面の色を差し替える)
async function ThemeStyle() {
  const { themeColor } = await getTeamSettings();
  return themeColor === "blue" ? null : <style>{themeCss(themeColor)}</style>;
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <Suspense fallback={null}>
          <ThemeStyle />
        </Suspense>
        <PullToRefresh />
        <SiteHeader />
        <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">{children}</main>
      </body>
    </html>
  );
}
