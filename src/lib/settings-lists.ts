import type { CostItemDef } from "@/lib/games/costs";
import type { GameTypeDef } from "@/lib/games/type-label";

// 設定画面の「試合の種類」「当日のお金の項目」の一覧(JSON)を確かめる。
// 並びはそのまま表示の順。id がない行は新しく足す行(id は呼ぶ側で作る)

const ID = /^[a-z0-9_-]{1,40}$/;
type Result<T> = { ok: true; rows: T[] } | { ok: false; error: string };

function readRows(json: string): Record<string, unknown>[] | null {
  try {
    const rows = JSON.parse(json || "[]");
    return Array.isArray(rows) ? rows.map((r) => (r ?? {}) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const idOf = (r: Record<string, unknown>) => (typeof r.id === "string" && ID.test(r.id) ? r.id : null);
const nameOf = (r: Record<string, unknown>) => String(r.name ?? "").trim().replace(/\s+/g, " ");

export type GameTypeRow = Omit<GameTypeDef, "id"> & { id: string | null };

export function parseGameTypeRows(json: string): Result<GameTypeRow> {
  const rows = readRows(json);
  if (!rows || rows.length > 20) return { ok: false, error: "試合の種類は20個までです。" };
  const out: GameTypeRow[] = rows.map((r) => ({
    id: idOf(r),
    name: nameOf(r),
    hasTournament: r.hasTournament === true,
    inStats: r.inStats !== false,
    hidden: r.hidden === true,
  }));
  return checkNames(out, "試合の種類", (rs) => rs.some((r) => !r.hidden) || "試合の種類を1つは表示にしてください。");
}

export type CostItemRow = Omit<CostItemDef, "id"> & { id: string | null };

export function parseCostItemRows(json: string): Result<CostItemRow> {
  const rows = readRows(json);
  if (!rows || rows.length > 30) return { ok: false, error: "当日のお金の項目は30個までです。" };
  const out: CostItemRow[] = rows.map((r) => ({
    id: idOf(r),
    name: nameOf(r),
    direction: r.direction === "receive" ? "receive" : "pay",
    hidden: r.hidden === true,
  }));
  return checkNames(out, "当日のお金の項目", (rs) => rs.some((r) => !r.hidden) || "当日のお金の項目を1つは表示にしてください。");
}

function checkNames<T extends { name: string }>(rows: T[], label: string, extra: (rows: T[]) => true | string): Result<T> {
  for (const [i, r] of rows.entries()) {
    if (!r.name || r.name.length > 20) return { ok: false, error: `${label} ${i + 1}つ目: 名前を20文字以内で入れてください。` };
  }
  if (new Set(rows.map((r) => r.name)).size !== rows.length) return { ok: false, error: `${label}に同じ名前があります。` };
  const e = extra(rows);
  return e === true ? { ok: true, rows } : { ok: false, error: e };
}
