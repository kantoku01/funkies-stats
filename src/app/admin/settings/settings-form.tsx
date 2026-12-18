"use client";

import { useActionState, useState } from "react";
import { formatMinutes, formatQualifyRatio, LINE_SECTIONS, WEEKDAY_LABEL, type TeamSettings } from "@/lib/settings";
import { THEME_COLOR_KEYS, THEME_COLORS } from "@/lib/theme";
import { resetLogo, saveSettings, uploadLogo, type SettingsState } from "./actions";

const input = "block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base";
const initial: SettingsState = { message: null };

function Message({ state }: { state: SettingsState }) {
  if (!state.message) return null;
  return (
    <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>
      {state.message}
    </p>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

// 年度の区切り: upcomingMonth は次の年度の始まりの月、nextSeason はその年度
export function SettingsForm({
  settings,
  upcomingMonth,
  nextSeason,
}: {
  settings: TeamSettings;
  upcomingMonth: number;
  nextSeason: number;
}) {
  const [state, action, pending] = useActionState(saveSettings, initial);
  const [month, setMonth] = useState(upcomingMonth);
  const [theme, setTheme] = useState(settings.themeColor);
  return (
    <form action={action} className="space-y-6">
      <section className="space-y-3">
        <h2 className="font-bold">チーム</h2>
        <Field label="チーム名" hint="画面左上・ページのタイトル・LINE の文面などに出ます。">
          <input name="teamName" defaultValue={settings.teamName} maxLength={30} required className={input} />
        </Field>
        <Field label="試合映像の URL(任意)" hint="スケジュールの LINE に「◆試合映像」として入ります。空欄なら入れません。">
          <input name="videoUrl" type="url" inputMode="url" defaultValue={settings.videoUrl ?? ""} placeholder="https://youtube.com/..." className={input} />
        </Field>
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">試合</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="試合の長さ(分)" hint={`今は ${formatMinutes(settings.gameMinutes)}。終了時間の計算に使います。`}>
            <input name="gameMinutes" inputMode="numeric" defaultValue={settings.gameMinutes} className={input} />
          </Field>
          <Field label="集合は開始の何分前" hint="試合の入力で自動で入る集合時間です。">
            <input name="meetBeforeMinutes" inputMode="numeric" defaultValue={settings.meetBeforeMinutes} className={input} />
          </Field>
        </div>
        <Field label="ユニフォームの色" hint="「、」で区切って入れます(例: 青、黒)。試合の入力の選択肢になります。">
          <input name="uniformColors" defaultValue={settings.uniformColors.join("、")} className={input} />
        </Field>
        <Field label="配車グループ" hint="「、」で区切って1〜5個(例: グループA、グループB)。選手ごとに選べます。減らしたグループの人は「個別」になります。">
          <input name="carpoolGroups" defaultValue={settings.carpoolGroups.join("、")} className={input} />
        </Field>
        <fieldset className="space-y-1">
          <legend className="text-sm font-medium">前日の LINE に出す項目</legend>
          <div className="grid grid-cols-2 gap-2">
            {LINE_SECTIONS.map((s) => (
              <label key={s.key} className="flex min-h-11 items-center gap-2 rounded-md border border-slate-300 bg-white px-3">
                <input type="checkbox" name="lineSections" value={s.key} defaultChecked={settings.lineSections.includes(s.key)} className="size-5" />
                {s.label}
              </label>
            ))}
          </div>
          <span className="block text-xs text-slate-500">外した項目は、LINE の文面にも試合の入力画面にも出なくなります。</span>
        </fieldset>
      </section>

      <section className="space-y-3">
        <h2 className="font-bold">予定・成績</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field label="出欠を取る曜日" hint="予定タブに毎週自動で並ぶ曜日です。">
            <select name="scheduleWeekday" defaultValue={settings.scheduleWeekday} className={input}>
              {WEEKDAY_LABEL.map((w, i) => (
                <option key={w} value={i}>
                  {w}曜
                </option>
              ))}
            </select>
          </Field>
          <Field label="規定打席の係数" hint="規定打席 = チームの試合数 × これ">
            <select name="qualifyRatio" defaultValue={formatQualifyRatio(settings.qualifyPaTenths)} className={input}>
              {Array.from({ length: 26 }, (_, i) => formatQualifyRatio(i + 5)).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </Field>
          <Field label="防御率の基準イニング" hint="防御率 = 自責点 × これ ÷ 投球回">
            <select name="eraInnings" defaultValue={settings.eraInnings} className={input}>
              {[5, 6, 7, 8, 9].map((n) => (
                <option key={n} value={n}>
                  {n}イニング
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field
          label="年度の始まり"
          hint={
            month === upcomingMonth
              ? `${nextSeason}年度は${upcomingMonth}月始まりです。`
              : `${nextSeason}年度から${month}月始まりになります。今の${nextSeason - 1}年度は、${nextSeason}年度が始まる前の日まで続きます。これまでの成績の年度は変わりません。`
          }
        >
          <select name="seasonStartMonth" value={month} onChange={(e) => setMonth(Number(e.target.value))} className={input}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {m}月
              </option>
            ))}
          </select>
        </Field>
      </section>

      <fieldset className="space-y-2">
        <legend className="font-bold">テーマカラー</legend>
        <div className="grid grid-cols-4 gap-2">
          {THEME_COLOR_KEYS.map((k) => (
            <label
              key={k}
              className={`flex flex-col items-center gap-1 rounded-md border p-2 text-xs ${theme === k ? "border-slate-900 ring-2 ring-slate-900" : "border-slate-300"}`}
            >
              <input type="radio" name="themeColor" value={k} checked={theme === k} onChange={() => setTheme(k)} className="sr-only" />
              <span aria-hidden className="size-8 rounded-full" style={{ backgroundColor: THEME_COLORS[k].shades[6] }} />
              {THEME_COLORS[k].label}
            </label>
          ))}
        </div>
        <span className="block text-xs text-slate-500">画面の上の帯やボタンの色です。ホーム画面に追加したときのバーの色も変わります。</span>
      </fieldset>

      <div className="space-y-2">
        <button type="submit" disabled={pending} className="min-h-12 w-full rounded-md bg-brand-600 text-lg font-bold text-white disabled:opacity-60">
          {pending ? "保存中…" : "保存する"}
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}

// ロゴ: アップロードで差し替え、元に戻す
export function LogoForm({ logoUrl }: { logoUrl: string | null }) {
  const [upState, upAction, uploading] = useActionState(uploadLogo, initial);
  const [resetState, resetAction, resetting] = useActionState(resetLogo, initial);
  return (
    <section className="space-y-3">
      <h2 className="font-bold">ロゴ</h2>
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl ?? "/logo.png"} alt="今のロゴ" className="size-16 rounded-lg border border-slate-200 object-cover" />
        <p className="text-xs text-slate-500">画面左上と、ホーム画面に追加したときのアイコンに出ます。正方形の PNG・JPEG・WebP(2MB まで)がきれいに出ます。</p>
      </div>
      <form action={upAction} className="flex items-center gap-2">
        <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" required className="min-w-0 flex-1 text-sm" />
        <button type="submit" disabled={uploading} className="min-h-11 shrink-0 rounded-md border border-brand-600 px-3 font-bold text-brand-700 disabled:opacity-60">
          {uploading ? "送信中…" : "変える"}
        </button>
      </form>
      <Message state={upState} />
      {logoUrl && (
        <form action={resetAction}>
          <button type="submit" disabled={resetting} className="text-sm text-slate-600 underline">
            元のロゴに戻す
          </button>
          <Message state={resetState} />
        </form>
      )}
    </section>
  );
}
