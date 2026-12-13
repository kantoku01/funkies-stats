// チームの設定。画面の「編集 > 設定」で変える。DB に行がなければこの既定値(ファンキーズの今の値)

export type TeamSettings = {
  teamName: string;
  logoUrl: string | null; // 未設定なら /logo.png
  videoUrl: string | null; // 試合映像(スケジュールの LINE に入れる)
  gameMinutes: number; // 試合の長さ
  meetBeforeMinutes: number; // 集合は開始の何分前
  uniformColors: string[];
  scheduleWeekday: number; // 出欠を取る曜日(0 = 日曜 … 6 = 土曜)
  eraInnings: number; // 防御率の基準イニング
};

export const DEFAULT_SETTINGS: TeamSettings = {
  teamName: "ファンキーズ",
  logoUrl: null,
  videoUrl: "https://youtube.com/channel/UCkl5EteK2qpeBFyiQ1VsxuA?feature=share",
  gameMinutes: 120,
  meetBeforeMinutes: 50,
  uniformColors: ["青", "黒"],
  scheduleWeekday: 0,
  eraInnings: 7,
};

export const WEEKDAY_LABEL = ["日", "月", "火", "水", "木", "金", "土"] as const;

// 「試合の長さ」の表示: 120 → "2時間"、90 → "1時間30分"
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h > 0 ? `${h}時間` : null, m > 0 ? `${m}分` : null].filter(Boolean).join("") || "0分";
}
