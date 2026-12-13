// 月ごとの予定・出欠ページで使う日付の計算(日付は日本の暦日 "YYYY-MM-DD" の文字列で扱う)

export type Answer = "yes" | "maybe" | "no";
export const ANSWER_MARK: Record<Answer, string> = { yes: "○", maybe: "△", no: "×" };
export const ANSWER_LABEL: Record<Answer, string> = { yes: "参加", maybe: "未定", no: "不参加" };

export type Month = { year: number; month: number }; // month は 1〜12

// "2026-11" → { year: 2026, month: 11 }
export function parseMonth(value: string): Month | null {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null;
  return { year, month };
}

export const monthKey = ({ year, month }: Month) => `${year}-${String(month).padStart(2, "0")}`;
export const monthLabel = ({ year, month }: Month) => `${year}年${month}月`;

export function shiftMonth({ year, month }: Month, delta: number): Month {
  const i = year * 12 + (month - 1) + delta;
  return { year: Math.floor(i / 12), month: (i % 12) + 1 };
}

// その月の最初と最後の日
export function monthRange({ year, month }: Month): { first: string; last: string } {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, "0");
  return { first: `${year}-${mm}-01`, last: `${year}-${mm}-${String(last).padStart(2, "0")}` };
}

// その月の日曜日
// その月の、指定した曜日(0 = 日曜 … 6 = 土曜。設定の「出欠を取る曜日」)の日付
export function weekdaysOf({ year, month }: Month, weekday = 0): string[] {
  const days: string[] = [];
  const d = new Date(Date.UTC(year, month - 1, 1));
  while (d.getUTCDay() !== weekday) d.setUTCDate(d.getUTCDate() + 1);
  while (d.getUTCMonth() === month - 1) {
    days.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return days;
}

export const sundaysOf = (m: Month) => weekdaysOf(m, 0);

// ページに並べる日付: 設定の曜日 + 足した日付(重複なし、日付順)
export function scheduleDays(m: Month, extraDays: string[], weekday = 0): string[] {
  const { first, last } = monthRange(m);
  const extras = extraDays.filter((d) => d >= first && d <= last);
  return [...new Set([...weekdaysOf(m, weekday), ...extras])].sort();
}

export const isWeekday = (day: string, weekday: number) => new Date(`${day}T00:00:00Z`).getUTCDay() === weekday;
export const isSunday = (day: string) => isWeekday(day, 0);

// 日付ごとの集計
export function countAnswers(answers: { answer: Answer }[]): Record<Answer, number> {
  const c: Record<Answer, number> = { yes: 0, maybe: 0, no: 0 };
  for (const a of answers) c[a.answer] += 1;
  return c;
}

// 参加者登録の初期チェック: ○ と △ は参加扱い
export const countsAsAttending = (a: Answer | null | undefined) => a === "yes" || a === "maybe";

// 活動予定のメモ「14:00〜16:00 東雲運動広場グラウンド」から、試合予定に移す開始時間と場所を取り出す。
// rest は残りのメモ(「(年内最終活動日)/19:00〜 忘年会」など)
export function parseActivityNote(note: string | null): { start: string | null; venue: string | null; rest: string | null } {
  const text = (note ?? "").trim();
  const m = /^(\d{1,2}):(\d{2})\s*[〜~～-]\s*(?:\d{1,2}:\d{2})?\s*([^\s(（/]*)/.exec(text);
  if (!m) return { start: null, venue: null, rest: text || null };
  const rest = text.slice(m[0].length).trim();
  return { start: `${m[1].padStart(2, "0")}:${m[2]}`, venue: m[3] || null, rest: rest || null };
}

// /schedule で開く月: 今月の予定日がもう全部終わっていたら来月
export function monthToOpen(today: string, daysThisMonth: string[]): Month {
  const m = parseMonth(today.slice(0, 7))!;
  const last = daysThisMonth.reduce((a, b) => (a > b ? a : b), "");
  return last !== "" && today > last ? shiftMonth(m, 1) : m;
}
