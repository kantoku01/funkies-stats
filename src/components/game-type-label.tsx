import { gameTypeLabel, type GameTypeInfo } from "@/lib/games/type-label";

// 試合の種類の小さな札。大会のある種類(公式戦など)はピンク、ほかは灰色
export function GameTypeLabel({ game, className = "" }: { game: GameTypeInfo; className?: string }) {
  const official = game.type?.has_tournament ?? false;
  return (
    <span
      className={`inline-block max-w-full rounded px-1.5 py-0.5 text-[11px] font-bold leading-tight ${
        official ? "bg-accent-500/10 text-accent-600" : "bg-slate-100 text-slate-500"
      } ${className}`}
    >
      {gameTypeLabel(game)}
    </span>
  );
}
