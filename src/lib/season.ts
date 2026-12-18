import type { SeasonRule } from "@/lib/settings";

// 年度 = 始まった年の名前で呼ぶ。区切り(何月始まりか)は設定で変えられ、変えたら次の年度から使う。
// rules が空なら1月始まり(暦年)

// 日本時間の今日(YYYY-MM-DD)
export function todayInJapan(now: Date): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
}

// その年度が何月始まりか(DB の season_start と同じ)
export function seasonStartMonth(season: number, rules: SeasonRule[] = []): number {
  const rule = [...rules].filter((r) => r.from <= season).sort((a, b) => b.from - a.from)[0];
  return rule?.month ?? 1;
}

const pad = (n: number) => String(n).padStart(2, "0");
const startOf = (season: number, rules: SeasonRule[]) => `${season}-${pad(seasonStartMonth(season, rules))}-01`;

// 日付がどの年度か(DB の season_of と同じ)
export function seasonOf(date: string, rules: SeasonRule[] = []): number {
  const year = Number(date.slice(0, 4));
  return date >= startOf(year, rules) ? year : year - 1;
}

// 年度の最初の日と最後の日(YYYY-MM-DD)
export function seasonRange(season: number, rules: SeasonRule[] = []): { start: string; end: string } {
  const next = new Date(`${startOf(season + 1, rules)}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() - 1);
  return { start: startOf(season, rules), end: next.toISOString().slice(0, 10) };
}

// 日本時間の今日の年度
export function currentSeason(now: Date, rules: SeasonRule[] = []): number {
  return seasonOf(todayInJapan(now), rules);
}

// 区切りを month 月始まりに変えるときの新しい履歴。今の年度はそのままにして、
// まだ始まっていない次の年度から新しい月で始める(今の年度はその前日まで伸びる・縮む)
export function changeSeasonStart(rules: SeasonRule[], month: number, today: string): SeasonRule[] {
  let from = seasonOf(today, rules) + 1;
  while (`${from}-${pad(month)}-01` <= today) from += 1;
  const kept = rules.filter((r) => r.from < from);
  return seasonStartMonth(from, kept) === month ? kept : [...kept, { from, month }];
}

// 今の設定で、次に始まる年度が何月始まりか(設定画面に出す値)
export function upcomingStartMonth(rules: SeasonRule[], today: string): number {
  return seasonStartMonth(seasonOf(today, rules) + 1, rules);
}
