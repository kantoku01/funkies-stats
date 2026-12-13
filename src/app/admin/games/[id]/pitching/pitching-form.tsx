"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import type { PitchingRowInput } from "@/lib/games/pitching-form";
import { savePitching, type PitchingState } from "./actions";

type Member = { id: string; name: string; number: string };
const input = "block min-h-11 w-full rounded-md border border-slate-300 bg-white px-2 text-center text-base";
const DECISIONS = [
  ["", "なし"],
  ["win", "勝"],
  ["loss", "負"],
  ["save", "S"],
] as const;

// 投げた人を登板順に並べて、投球回・自責点・勝敗を入れる
export function PitchingForm({
  gameId,
  members,
  initial,
  eraInnings,
}: {
  gameId: string;
  members: Member[];
  initial: PitchingRowInput[];
  eraInnings: number;
}) {
  const [state, action, pending] = useActionState<PitchingState, FormData>(savePitching, { message: null });
  const [rows, setRows] = useState<PitchingRowInput[]>(initial);
  const set = (i: number, patch: Partial<PitchingRowInput>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const used = new Set(rows.map((r) => r.playerId));
  const next = members.find((m) => !used.has(m.id));

  return (
    <form action={action} className="space-y-3 pb-24">
      <input type="hidden" name="gameId" value={gameId} />
      <input type="hidden" name="rows" value={JSON.stringify(rows)} />
      {rows.length === 0 && <p className="text-sm text-slate-600">「＋ 投手を追加」で、投げた人を登板順に足してください。</p>}
      {rows.map((r, i) => (
        <div key={i} className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-sm font-bold text-slate-500">{i + 1}番手</span>
            <select
              aria-label="投げた人"
              value={r.playerId}
              onChange={(e) => set(i, { playerId: e.target.value })}
              className="block min-h-11 min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2 text-base"
            >
              {members
                .filter((m) => m.id === r.playerId || !used.has(m.id))
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.number ? `${m.number} ` : ""}
                    {m.name}
                  </option>
                ))}
            </select>
            <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="shrink-0 rounded-md border border-red-300 px-3 py-2 text-sm text-red-700">
              消す
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-sm">
            <label className="space-y-1">
              <span className="text-slate-600">投球回</span>
              <input aria-label="投球回" inputMode="numeric" value={r.innings} onChange={(e) => set(i, { innings: e.target.value })} placeholder="5" className={input} />
            </label>
            <label className="space-y-1">
              <span className="text-slate-600">+アウト</span>
              <select aria-label="アウト" value={r.outs} onChange={(e) => set(i, { outs: e.target.value })} className={input}>
                <option value="0">0</option>
                <option value="1">1/3</option>
                <option value="2">2/3</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-600">自責点</span>
              <input aria-label="自責点" inputMode="numeric" value={r.earnedRuns} onChange={(e) => set(i, { earnedRuns: e.target.value })} placeholder="0" className={input} />
            </label>
          </div>
          <div className="grid grid-cols-4 gap-1 text-sm">
            {DECISIONS.map(([value, label]) => (
              <label
                key={label}
                className="flex min-h-10 items-center justify-center rounded-md border border-slate-300 bg-white has-[:checked]:border-brand-600 has-[:checked]:bg-brand-600 has-[:checked]:font-bold has-[:checked]:text-white"
              >
                <input type="radio" name={`decision-${i}`} checked={r.decision === value} onChange={() => set(i, { decision: value })} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </div>
      ))}
      {next && (
        <button
          type="button"
          onClick={() => setRows((rs) => [...rs, { playerId: next.id, innings: "", outs: "0", earnedRuns: "", decision: "" }])}
          className="min-h-11 w-full rounded-md border border-brand-600 font-bold text-brand-700"
        >
          ＋ 投手を追加
        </button>
      )}
      <p className="text-xs text-slate-500">投げた人はその試合の参加者から選びます。防御率は 自責点 × {eraInnings} ÷ 投球回 で計算します。</p>

      <div className="fixed inset-x-0 bottom-0 border-t border-slate-200 bg-white/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {state.message && (
          <p role="alert" className="mx-auto mb-2 max-w-3xl text-sm text-red-700">
            {state.message}
          </p>
        )}
        <div className="mx-auto flex max-w-3xl gap-3">
          <Link href={`/games/${gameId}`} className="flex min-h-12 items-center rounded-md border border-slate-300 bg-white px-4">
            あとで
          </Link>
          <button type="submit" disabled={pending} className="min-h-12 flex-1 rounded-md bg-brand-600 text-lg font-bold text-white disabled:opacity-60">
            {pending ? "保存中…" : "投手成績を保存"}
          </button>
        </div>
      </div>
    </form>
  );
}
