import { describe, expect, test } from "vitest";
import { costLines, costText, ourShare, parseCostForm, type CostItemDef, type GameCost } from "./costs";

const ITEMS: CostItemDef[] = [
  { id: "ground", name: "グラウンド代", direction: "pay", hidden: false },
  { id: "umpire", name: "審判代", direction: "pay", hidden: false },
  { id: "ground_umpire", name: "グラウンド代＋審判代", direction: "pay", hidden: false },
  { id: "opponent", name: "相手チームへ", direction: "pay", hidden: false },
  { id: "fee", name: "参加費", direction: "receive", hidden: false },
];

const fd = (e: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(e)) f.set(k, v);
  return f;
};
const cost = (c: Partial<GameCost>): GameCost => ({
  id: "1",
  item: "umpire",
  amount: 7000,
  opponent_share: 0,
  payer: "undecided",
  player_id: null,
  memo: null,
  ledger_entry_id: null,
  ...c,
});

describe("当日のお金", () => {
  test("相手チームからの分を引いた額がこちらの負担", () => {
    expect(ourShare({ amount: 7000, opponent_share: 5000 })).toBe(2000);
    expect(costText(cost({ opponent_share: 5000 }), ITEMS)).toBe("審判代 7,000円(うち相手チームから 5,000円)");
  });
  test("前日の LINE の行", () => {
    const lines = costLines(
      [cost({ opponent_share: 5000 }), cost({ id: "2", item: "ground", amount: 12000, payer: "player", player_id: "p" })],
      () => "安達",
      ITEMS,
    );
    expect(lines).toEqual([
      "審判代 7,000円(うち相手チームから 5,000円) / 支払い未定",
      "グラウンド代 12,000円 / 安達さん立て替え",
      "こちらの負担 合計 14,000円",
    ]);
    expect(costLines([], () => null, ITEMS)).toEqual([]);
  });
  test("受け取る項目は払う人を書かず、こちらの負担から引く", () => {
    const lines = costLines([cost({ item: "ground", amount: 12000, payer: "club" }), cost({ id: "2", item: "fee", amount: 5500 })], () => null, ITEMS);
    expect(lines).toEqual(["グラウンド代 12,000円 / 部費から", "参加費 5,500円を受け取る", "こちらの負担 合計 6,500円"]);
    const r = parseCostForm(fd({ item: "fee", amount: "5500", opponentShare: "100", payer: "club" }), ITEMS);
    expect(r.ok && r.values).toEqual({ item: "fee", amount: 5500, opponentShare: 0, payer: "undecided", playerId: null, memo: null });
    expect(parseCostForm(fd({ item: "nothing", amount: "100" }), ITEMS).ok).toBe(false);
  });
  test("入力: 全角・カンマも数字にする。相手チームへの支払いに相手チームからは付かない", () => {
    const r = parseCostForm(fd({ item: "umpire", amount: "７,０００円", opponentShare: "5000", payer: "club" }), ITEMS);
    expect(r.ok && r.values).toEqual({ item: "umpire", amount: 7000, opponentShare: 5000, payer: "club", playerId: null, memo: null });
    const o = parseCostForm(fd({ item: "opponent", amount: "3000", opponentShare: "1000", payer: "" }), ITEMS);
    expect(o.ok && o.values.opponentShare).toBe(0);
    expect(parseCostForm(fd({ item: "umpire", amount: "7000", opponentShare: "8000" }), ITEMS).ok).toBe(false);
  });
});

describe("項目", () => {
  test("グラウンド代＋審判代は経費のグラウンド・審判代", async () => {
    const { costLedgerCategory } = await import("./costs");
    expect(costLedgerCategory("ground_umpire")).toBe("ground");
    expect(costLedgerCategory("opponent")).toBe("opponent");
    expect(costLedgerCategory("c1234")).toBe("other_expense"); // 足した項目
  });
});

describe("parseCostRows", () => {
  test("空の行は飛ばし、間違いは何行目かを返す", async () => {
    const { parseCostRows } = await import("./costs");
    const ok = parseCostRows(JSON.stringify([{ item: "ground_umpire", amount: "11000", opponentShare: "5500", payer: "" }, { item: "ground", amount: "" }]), ITEMS);
    expect(ok.ok && ok.values).toEqual([
      { item: "ground_umpire", amount: 11000, opponentShare: 5500, payer: "undecided", playerId: null, memo: null, id: null },
    ]);
    const ng = parseCostRows(JSON.stringify([{ item: "ground", amount: "abc" }]), ITEMS);
    expect(ng.ok || ng.error).toBe("当日のお金 1行目: 金額を数字で入れてください。");
  });
});
