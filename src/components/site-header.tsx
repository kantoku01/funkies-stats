import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { isLoggedIn } from "@/lib/auth";
import { getTeamSettings } from "@/lib/data/settings";
import { DEFAULT_SETTINGS } from "@/lib/settings";
import { NavTabs } from "./nav-tabs";

export function SiteHeader() {
  return (
    <header className="bg-brand-600 text-white">
      <div className="mx-auto flex h-12 max-w-3xl items-center justify-between px-4">
        {/* チーム名とロゴは設定から。読み込むまでは既定のロゴと名前を出す */}
        <Suspense fallback={<Brand name={DEFAULT_SETTINGS.teamName} logoUrl={null} />}>
          <TeamBrand />
        </Suspense>
        {/* ログイン状態の確認はリクエスト時に行うので、ヘッダー本体を待たせない */}
        <Suspense fallback={null}>
          <AuthStatus />
        </Suspense>
      </div>
      <NavTabs />
    </header>
  );
}

async function TeamBrand() {
  const { teamName, logoUrl } = await getTeamSettings();
  return <Brand name={teamName} logoUrl={logoUrl} />;
}

function Brand({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-2 font-bold">
      {logoUrl ? (
        // 設定でアップロードしたロゴ(外部の URL なので next/image ではなく img)
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" width={32} height={32} className="size-8 shrink-0 rounded-md object-cover" />
      ) : (
        <Image src="/logo.png" alt="" width={32} height={32} className="rounded-md" preload />
      )}
      <span className="truncate">{name}</span>
    </Link>
  );
}

async function AuthStatus() {
  if (!(await isLoggedIn())) {
    return (
      <Link href="/login" className="text-sm text-white/90 underline-offset-4 hover:underline">
        編集者ログイン
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-3 text-sm">
      <Link href="/admin" className="text-white/90 underline-offset-4 hover:underline">
        編集
      </Link>
      <form action="/auth/signout" method="post">
        <button type="submit" className="min-h-11 text-white/90 underline-offset-4 hover:underline">
          ログアウト
        </button>
      </form>
    </div>
  );
}
