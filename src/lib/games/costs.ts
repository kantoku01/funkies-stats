import { formatYen } from "@/lib/ledger/categories";

// 試合の当日のお金。相手チームから受け取るお金は、支払いの「うち相手チームから」として合算する

// 項目は設定で変えられる(cost_items)。はじめからあるのは ground / umpire / ground_umpire / opponent / other(非表示)。
// direction: pay = 払う(経費に記録する)/ receive = 相手から受け取る(経費には記録せず、こちらの負担から引く)
export type CostItem = string;
export type CostItemDef = { id: string; name: string; direction: "pay" | "receive"; hidden: boolean };
export type CostPayer = "undecided" | "club" | "player";

export const costItemName = (items: CostItemDef[], id: string) => items.find((i) => i.id === id)?.name ?? "その他";
export const isReceive = (items: CostItemDef[], id: string) => items.find((i) => i.id === id)?.direction === "receive";
// 「相手チームから」の内訳を入れられる項目(払う項目のうち、相手チームへ払うもの以外)
export const allowsOpponentShare = (items: CostItemDef[], id: string) => id !== "opponent" && !isReceive(items, id);

export type GameCost = {
  id: string;
  item: CostItem;
  amount: number;
  opponent_share: number;
  payer: CostPayer;
  player_id: string | null;
  memo: string | null;
  ledger_entry_id: string | null;
};

// こちらの負担(経費に記録する額)
export const ourShare = (c: Pick<GameCost, "amount" | "opponent_share">) => c.amount - c.opponent_share;

// 経費の種類: グラウンド代・審判代はまとめて「グラウンド・審判代」。足した項目は「その他の支出」
export function costLedgerCategory(item: CostItem): "ground" | "opponent" | "other_expense" {
  if (item === "opponent") return "opponent";
  return item === "ground" || item === "umpire" || item === "ground_umpire" ? "ground" : "other_expense";
}

// 「審判代 7,000円(うち相手チームから 5,000円)」/ 受け取る項目は「参加費 5,500円を受け取る」
export function costText(c: Pick<GameCost, "item" | "amount" | "opponent_share" | "memo">, items: CostItemDef[]): string {
  const memo = c.memo ? ` ${c.memo}` : "";
  if (isReceive(items, c.item)) return `${costItemName(items, c.item)} ${formatYen(c.amount)}を受け取る${memo}`;
  const share = c.opponent_share > 0 ? `(うち相手チームから ${formatYen(c.opponent_share)})` : "";
  return `${costItemName(items, c.item)} ${formatYen(c.amount)}${share}${memo}`;
}

// こちらの負担に足す額(受け取る項目はマイナス)
export const signedShare = (c: Pick<GameCost, "item" | "amount" | "opponent_share">, items: CostItemDef[]) =>
  isReceive(items, c.item) ? -c.amount : ourShare(c);

// 「支払い: 未定 / 部費から / 安達さん立て替え」
export function payerText(c: Pick<GameCost, "payer">, playerName: string | null): string {
  if (c.payer === "club") return "部費から";
  if (c.payer === "player") return `${playerName ?? "選手"}さん立て替え`;
  return "支払い未定";
}

// 前日の LINE に載せる行(なければ空)
export function costLines(costs: GameCost[], nameOf: (id: string) => string | null, items: CostItemDef[]): string[] {
  if (costs.length === 0) return [];
  const total = costs.reduce((s, c) => s + signedShare(c, items), 0);
  return [
    ...costs.map((c) =>
      isReceive(items, c.item) ? costText(c, items) : `${costText(c, items)} / ${payerText(c, c.player_id ? nameOf(c.player_id) : null)}`,
    ),
    `こちらの負担 合計 ${formatYen(total)}`,
  ];
}

export type CostFormValues = { item: CostItem; amount: number; opponentShare: number; payer: CostPayer; playerId: string | null; memo: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const toInt = (s: string) => Number(s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[,，円\s]/g, ""));

// items は設定の項目(非表示も含む。前に入れた分を直せるように)
export function parseCostForm(formData: FormData, items: CostItemDef[]): { ok: true; values: CostFormValues } | { ok: false; error: string } {
  const str = (k: string) => String(formData.get(k) ?? "").trim();
  const item = str("item");
  if (!items.some((i) => i.id === item)) return { ok: false, error: "項目を選んでください。" };
  const receive = isReceive(items, item);
  const amount = toInt(str("amount"));
  if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) return { ok: false, error: "金額を数字で入れてください。" };
  const shareRaw = str("opponentShare");
  const opponentShare = !allowsOpponentShare(items, item) || shareRaw === "" ? 0 : toInt(shareRaw);
  if (!Number.isInteger(opponentShare) || opponentShare < 0 || opponentShare > amount) {
    return { ok: false, error: "相手チームからの額は、0円から総額までで入れてください。" };
  }
  const payerRaw = str("payer");
  let payer: CostPayer = "undecided";
  let playerId: string | null = null;
  // 受け取る項目は払う人を持たない
  if (receive) payer = "undecided";
  else if (payerRaw === "club") payer = "club";
  else if (UUID.test(payerRaw)) {
    payer = "player";
    playerId = payerRaw;
  }
  const memo = str("memo");
  if (memo.length > 100) return { ok: false, error: "メモは100文字以内で入れてください。" };
  return { ok: true, values: { item, amount, opponentShare, payer, playerId, memo: memo || null } };
}

// 試合の入力画面でまとめて入れた当日のお金(JSON)を読む。空の行は飛ばす。id は今ある行(直すとき)
export type CostRowValues = CostFormValues & { id: string | null };
export function parseCostRows(json: string, items: CostItemDef[]): { ok: true; values: CostRowValues[] } | { ok: false; error: string } {
  let rows: unknown;
  try {
    rows = JSON.parse(json || "[]");
  } catch {
    return { ok: false, error: "当日のお金の内容が正しくありません。" };
  }
  if (!Array.isArray(rows) || rows.length > 10) return { ok: false, error: "当日のお金は10件までです。" };
  const values: CostRowValues[] = [];
  for (const [i, row] of rows.entries()) {
    const r = (row ?? {}) as Record<string, unknown>;
    if (String(r.amount ?? "").trim() === "") continue;
    const f = new FormData();
    for (const k of ["item", "amount", "opponentShare", "payer", "memo"]) f.set(k, String(r[k] ?? ""));
    const parsed = parseCostForm(f, items);
    if (!parsed.ok) return { ok: false, error: `当日のお金 ${i + 1}行目: ${parsed.error}` };
    values.push({ ...parsed.values, id: typeof r.id === "string" && UUID.test(r.id) ? r.id : null });
  }
  return { ok: true, values };
}
