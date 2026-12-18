import type { ThemeColor } from "@/lib/theme";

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
  qualifyPaTenths: number; // 規定打席 = 試合数 × これ ÷ 10(12 = 1.2)
  seasonRules: SeasonRule[]; // 年度の始まりの月の履歴(空 = ずっと1月始まり)
  lineSections: LineSection[]; // 前日の LINE に出す項目
  carpoolGroups: string[]; // 配車グループの名前(1つ目が A の枠)
  themeColor: ThemeColor;
};

// 年度の区切り: from 年度から month 月始まり
export type SeasonRule = { from: number; month: number };

// 前日の LINE で、出す・出さないを選べる項目
export type LineSection = "bases" | "umpire" | "money" | "carpool";
export const LINE_SECTIONS: { key: LineSection; label: string }[] = [
  { key: "bases", label: "ベース" },
  { key: "umpire", label: "派遣審判" },
  { key: "money", label: "当日のお金" },
  { key: "carpool", label: "配車" },
];

export const DEFAULT_SETTINGS: TeamSettings = {
  teamName: "ファンキーズ",
  logoUrl: null,
  videoUrl: "https://youtube.com/channel/UCkl5EteK2qpeBFyiQ1VsxuA?feature=share",
  gameMinutes: 120,
  meetBeforeMinutes: 50,
  uniformColors: ["青", "黒"],
  scheduleWeekday: 0,
  eraInnings: 7,
  qualifyPaTenths: 12,
  seasonRules: [],
  lineSections: ["bases", "umpire", "money", "carpool"],
  carpoolGroups: ["グループA", "グループB"],
  themeColor: "blue",
};

// 配車グループの枠(players.carpool_group)。名前は carpoolGroups の順
export const CARPOOL_SLOTS = ["A", "B", "C", "D", "E"] as const;

export const WEEKDAY_LABEL = ["日", "月", "火", "水", "木", "金", "土"] as const;

// 「試合の長さ」の表示: 120 → "2時間"、90 → "1時間30分"
export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h > 0 ? `${h}時間` : null, m > 0 ? `${m}分` : null].filter(Boolean).join("") || "0分";
}

// 規定打席の係数の表示: 12 → "1.2"、10 → "1.0"
export const formatQualifyRatio = (tenths: number) => (tenths / 10).toFixed(1);
