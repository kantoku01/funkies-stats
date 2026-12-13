"use client";

import { useActionState } from "react";
import { formatMinutes, WEEKDAY_LABEL, type TeamSettings } from "@/lib/settings";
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

export function SettingsForm({ settings }: { settings: TeamSettings }) {
  const [state, action, pending] = useActionState(saveSettings, initial);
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
      </section>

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
        <p className="text-xs text-slate-500">画面左上に出ます。正方形の PNG・JPEG・WebP(2MB まで)がきれいに出ます。</p>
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
