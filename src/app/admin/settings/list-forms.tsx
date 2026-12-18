"use client";

import { useActionState, useState } from "react";
import type { CostItemDef } from "@/lib/games/costs";
import type { GameTypeDef } from "@/lib/games/type-label";
import { saveCostItems, saveGameTypes, type SettingsState } from "./actions";

const input = "block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-base";
const initial: SettingsState = { message: null };
const BUILT_IN = new Set(["official", "open", "ground", "umpire", "ground_umpire", "opponent", "other"]);

function Message({ state }: { state: SettingsState }) {
  if (!state.message) return null;
  return (
    <p role="status" className={`text-sm ${state.ok ? "text-emerald-700" : "text-red-700"}`}>
      {state.message}
    </p>
  );
}

function Check({ checked, onChange, disabled, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <label className={`flex items-center gap-1.5 text-sm ${disabled ? "text-slate-400" : ""}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-5" />
      {children}
    </label>
  );
}

// 並べ替え・消すの小さなボタン
function RowTools({ onUp, onDown, onRemove }: { onUp?: () => void; onDown?: () => void; onRemove?: () => void }) {
  const btn = "min-h-9 min-w-9 rounded-md border border-slate-300 text-sm disabled:opacity-30";
  return (
    <div className="flex gap-1">
      <button type="button" aria-label="上へ" onClick={onUp} disabled={!onUp} className={btn}>
        ↑
      </button>
      <button type="button" aria-label="下へ" onClick={onDown} disabled={!onDown} className={btn}>
        ↓
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} className="min-h-9 whitespace-nowrap rounded-md border border-red-300 px-2 text-sm text-red-700">
          消す
        </button>
      )}
    </div>
  );
}

function move<T>(rows: T[], i: number, d: -1 | 1): T[] {
  const next = [...rows];
  [next[i], next[i + d]] = [next[i + d], next[i]];
  return next;
}

type TypeRow = Omit<GameTypeDef, "id"> & { id: string | null; key: string };

// 試合の種類: 名前・大会を入れるか・成績に含めるか・非表示
export function GameTypesForm({ types, usedIds }: { types: GameTypeDef[]; usedIds: string[] }) {
  const [state, action, pending] = useActionState(saveGameTypes, initial);
  return (
    <form action={action} className="space-y-3">
      <h2 className="font-bold">試合の種類</h2>
      <p className="text-xs text-slate-500">
        名前を変えると、これまでの試合も新しい名前で出ます。試合で使った種類は消せないので、使わなくなったら「非表示」にしてください。
      </p>
      {/* 保存したら、足した行に付いた id で作り直す */}
      <TypeRows key={JSON.stringify(types)} types={types} usedIds={usedIds} />
      <button type="submit" disabled={pending} className="min-h-12 w-full rounded-md bg-brand-600 font-bold text-white disabled:opacity-60">
        {pending ? "保存中…" : "試合の種類を保存"}
      </button>
      <Message state={state} />
    </form>
  );
}

function TypeRows({ types, usedIds }: { types: GameTypeDef[]; usedIds: string[] }) {
  const [rows, setRows] = useState<TypeRow[]>(() => types.map((t) => ({ ...t, key: t.id })));
  const used = new Set(usedIds);
  const set = (i: number, patch: Partial<TypeRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <>
      <input type="hidden" name="rows" value={JSON.stringify(rows, (k, val) => (k === "key" ? undefined : val))} />
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={r.key} className={`space-y-2 rounded-md border border-slate-200 p-3 ${r.hidden ? "bg-slate-50" : "bg-white"}`}>
            <div className="flex items-center gap-2">
              <input aria-label="種類の名前" value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={20} className={input} />
              <RowTools
                onUp={i > 0 ? () => setRows((rs) => move(rs, i, -1)) : undefined}
                onDown={i < rows.length - 1 ? () => setRows((rs) => move(rs, i, 1)) : undefined}
                onRemove={r.id && (used.has(r.id) || BUILT_IN.has(r.id)) ? undefined : () => setRows((rs) => rs.filter((_, j) => j !== i))}
              />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              <Check checked={r.hasTournament} disabled={r.id !== null && used.has(r.id)} onChange={(v) => set(i, { hasTournament: v })}>
                大会・回戦を入れる
              </Check>
              <Check checked={r.inStats} onChange={(v) => set(i, { inStats: v })}>
                成績に含める
              </Check>
              <Check checked={r.hidden} onChange={(v) => set(i, { hidden: v })}>
                非表示
              </Check>
            </div>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => setRows((rs) => [...rs, { id: null, key: `new-${Date.now()}`, name: "", hasTournament: false, inStats: true, hidden: false }])}
        className="min-h-10 w-full rounded-md border border-brand-600 text-sm font-bold text-brand-700"
      >
        ＋ 種類を足す
      </button>
    </>
  );
}

type ItemRow = Omit<CostItemDef, "id"> & { id: string | null; key: string };

// 当日のお金の項目: 名前・払う / 受け取る・非表示
export function CostItemsForm({ items, usedIds }: { items: CostItemDef[]; usedIds: string[] }) {
  const [state, action, pending] = useActionState(saveCostItems, initial);
  return (
    <form action={action} className="space-y-3">
      <h2 className="font-bold">当日のお金の項目</h2>
      <p className="text-xs text-slate-500">
        「払う」項目は払う人を決めると経費に記録されます。「受け取る」項目(参加費など)は経費には記録せず、こちらの負担から引いて表示します。使ったことのある項目は消せないので「非表示」にしてください。
      </p>
      <ItemRows key={JSON.stringify(items)} items={items} usedIds={usedIds} />
      <button type="submit" disabled={pending} className="min-h-12 w-full rounded-md bg-brand-600 font-bold text-white disabled:opacity-60">
        {pending ? "保存中…" : "当日のお金の項目を保存"}
      </button>
      <Message state={state} />
    </form>
  );
}

function ItemRows({ items, usedIds }: { items: CostItemDef[]; usedIds: string[] }) {
  const [rows, setRows] = useState<ItemRow[]>(() => items.map((t) => ({ ...t, key: t.id })));
  const used = new Set(usedIds);
  const set = (i: number, patch: Partial<ItemRow>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <>
      <input type="hidden" name="rows" value={JSON.stringify(rows, (k, val) => (k === "key" ? undefined : val))} />
      <ul className="space-y-2">
        {rows.map((r, i) => {
          const locked = r.id !== null && used.has(r.id);
          return (
            <li key={r.key} className={`space-y-2 rounded-md border border-slate-200 p-3 ${r.hidden ? "bg-slate-50" : "bg-white"}`}>
              <div className="flex items-center gap-2">
                <input aria-label="項目の名前" value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={20} className={input} />
                <RowTools
                  onUp={i > 0 ? () => setRows((rs) => move(rs, i, -1)) : undefined}
                  onDown={i < rows.length - 1 ? () => setRows((rs) => move(rs, i, 1)) : undefined}
                  onRemove={r.id && (locked || BUILT_IN.has(r.id)) ? undefined : () => setRows((rs) => rs.filter((_, j) => j !== i))}
                />
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                {(["pay", "receive"] as const).map((d) => (
                  <label key={d} className={`flex items-center gap-1.5 ${locked || r.id === "opponent" ? "text-slate-400" : ""}`}>
                    <input
                      type="radio"
                      checked={r.direction === d}
                      disabled={locked || r.id === "opponent"}
                      onChange={() => set(i, { direction: d })}
                      className="size-5"
                    />
                    {d === "pay" ? "払う" : "相手から受け取る"}
                  </label>
                ))}
                <Check checked={r.hidden} onChange={(v) => set(i, { hidden: v })}>
                  非表示
                </Check>
              </div>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setRows((rs) => [...rs, { id: null, key: `new-${Date.now()}`, name: "", direction: "pay", hidden: false }])}
        className="min-h-10 w-full rounded-md border border-brand-600 text-sm font-bold text-brand-700"
      >
        ＋ 項目を足す
      </button>
    </>
  );
}
