import "server-only";
import { getSeasons } from "@/lib/data/stats";
import { getTeamSettings } from "@/lib/data/settings";
import { currentSeason } from "@/lib/season";

// 選手管理で選べるシーズン: 記録のあるシーズン + 今年度 + 来年度(年度が変わる前に背番号を準備できるように)
export async function getEditableSeasons(now: Date): Promise<number[]> {
  const thisYear = currentSeason(now, (await getTeamSettings()).seasonRules);
  const seasons = new Set([...(await getSeasons()), thisYear, thisYear + 1]);
  return [...seasons].sort((a, b) => b - a);
}

export function pickSeason(value: string | string[] | undefined, seasons: number[], fallback: number): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return seasons.includes(n) ? n : fallback;
}

// 今年度(選手管理の画面の初期値)
export async function thisSeason(now: Date): Promise<number> {
  return currentSeason(now, (await getTeamSettings()).seasonRules);
}
