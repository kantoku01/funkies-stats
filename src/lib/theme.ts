// テーマカラー。用意した色から選ぶ(文字が読みにくい色にならないように)。
// 選んだ色の薄い色〜濃い色(50〜900)をまとめて持ち、画面の --color-brand-* を差し替える

const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900] as const;

export const THEME_COLORS = {
  blue: { label: "青", shades: ["#eef6ff", "#d8eaff", "#b4d5fe", "#82b8fb", "#4b94f3", "#2479e3", "#0b63c4", "#0a4f9e", "#0d4380", "#10386a"] },
  navy: { label: "紺", shades: ["#eef2ff", "#e0e7ff", "#c7d2fe", "#a5b4fc", "#818cf8", "#6366f1", "#4f46e5", "#4338ca", "#3730a3", "#312e81"] },
  red: { label: "赤", shades: ["#fef2f2", "#fee2e2", "#fecaca", "#fca5a5", "#f87171", "#ef4444", "#dc2626", "#b91c1c", "#991b1b", "#7f1d1d"] },
  green: { label: "緑", shades: ["#ecfdf5", "#d1fae5", "#a7f3d0", "#6ee7b7", "#34d399", "#10b981", "#059669", "#047857", "#065f46", "#064e3b"] },
  orange: { label: "オレンジ", shades: ["#fff7ed", "#ffedd5", "#fed7aa", "#fdba74", "#fb923c", "#f97316", "#ea580c", "#c2410c", "#9a3412", "#7c2d12"] },
  purple: { label: "紫", shades: ["#faf5ff", "#f3e8ff", "#e9d5ff", "#d8b4fe", "#c084fc", "#a855f7", "#9333ea", "#7e22ce", "#6b21a8", "#581c87"] },
  pink: { label: "ピンク", shades: ["#fdf2f8", "#fce7f3", "#fbcfe8", "#f9a8d4", "#f472b6", "#ec4899", "#db2777", "#be185d", "#9d174d", "#831843"] },
  black: { label: "黒", shades: ["#fafafa", "#f4f4f5", "#e4e4e7", "#d4d4d8", "#a1a1aa", "#52525b", "#27272a", "#18181b", "#111113", "#09090b"] },
} as const;

export type ThemeColor = keyof typeof THEME_COLORS;
export const THEME_COLOR_KEYS = Object.keys(THEME_COLORS) as ThemeColor[];
export const isThemeColor = (v: unknown): v is ThemeColor => typeof v === "string" && v in THEME_COLORS;

// :root に入れる CSS(--color-brand-50 … 900)
export function themeCss(color: ThemeColor): string {
  const vars = SHADES.map((s, i) => `--color-brand-${s}:${THEME_COLORS[color].shades[i]}`).join(";");
  return `:root{${vars}}`;
}

// ホーム画面に追加したときのバーの色など(600)
export const themeMainColor = (color: ThemeColor) => THEME_COLORS[color].shades[6];
