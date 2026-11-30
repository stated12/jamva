import { db } from "@/lib/db";
import { todayIST } from "@/lib/format";
/**
 * Store earnings, all computed on the server from delivered orders (so an order can never be counted twice) plus the payout ledger.
 * Zero commission: the store earns 100% of the item price.
 *  - Online, paid, delivered before today ........ ready to be paid
 *  - Online, paid, delivered today ............... processing (closes tonight, payable tomorrow)
 *  - Cash on delivery, delivered by a rider ...... awaiting rider cash until Jamva has the cash and an admin releases it, then ready to be paid
 *  - Cash on self-pickup ......................... the customer paid the store directly: counted in earnings, nothing to pay out
 * Cancelled, rejected and refunded orders are never delivered, so they never appear here.
 */
export type TxStatus = "ready" | "processing" | "awaiting_cash" | "direct";
export function classify(o: any, cutoff: string): TxStatus {
  const pickup = !!o.address?.pickup;
  if (o.payment_method === "cod") return pickup ? "direct" : o.cod_released_at ? "ready" : "awaiting_cash";
  if (o.payment_status !== "paid") return "processing";
  return o.delivered_at && o.delivered_at < cutoff ? "ready" : "processing";
}
export async function merchantBalance(restaurantId: string) {
  const today = todayIST(); const cutoff = new Date(`${today}T00:00:00+05:30`).toISOString();
  const [{ data: done }, { data: live }, { data: led }] = await Promise.all([
    db().from("orders").select("id,code,subtotal_paise,delivered_at,payment_method,payment_status,address,cod_released_at").eq("restaurant_id", restaurantId).eq("status", "delivered").order("delivered_at", { ascending: false }).limit(5000),
    db().from("orders").select("subtotal_paise").eq("restaurant_id", restaurantId).in("status", ["placed", "accepted", "preparing", "ready", "picked_up"]),
    db().from("merchant_ledger").select("kind,amount_paise,status").eq("restaurant_id", restaurantId),
  ]);
  const all = (done || []).filter((o: any) => !["refunded", "refund_due"].includes(o.payment_status)); const sum = (a: any[]) => a.reduce((s: number, o: any) => s + (o.subtotal_paise || 0), 0);
  const tx = all.map((o: any) => ({ ...o, tx: classify(o, cutoff) as TxStatus }));
  const by = (k: TxStatus) => tx.filter((o: any) => o.tx === k);
  const todayAll = all.filter((o: any) => o.delivered_at && o.delivered_at >= cutoff);
  const rows = led || [];
  const adj = rows.filter((l: any) => l.kind === "adjustment").reduce((s: number, l: any) => s + l.amount_paise, 0);
  const paid = rows.filter((l: any) => l.kind === "payout" && l.status === "paid").reduce((s: number, l: any) => s + l.amount_paise, 0);
  const sending = rows.filter((l: any) => l.kind === "payout" && l.status === "pending").reduce((s: number, l: any) => s + l.amount_paise, 0);
  const failedN = rows.filter((l: any) => l.kind === "payout" && l.status === "failed").length;
  const ready = sum(by("ready")), processing = sum(by("processing")), awaitingCash = sum(by("awaiting_cash")), direct = sum(by("direct"));
  return {
    transactions: tx.slice(0, 40),
    earnedTotal: sum(all), orderCount: all.length, deliveredToday: { count: todayAll.length, subtotal: sum(todayAll) },
    inProgress: { count: (live || []).length, subtotal: sum(live || []) }, commission: 0,
    ready, processing, awaitingCash, direct, adjustments: adj, paid, sending, failedPayouts: failedN,
    payable: ready + adj - paid - sending,
    // kept for the admin payouts page
    eligible: ready, today: processing,
  };
}
export const razorpayXReady = () => !!(process.env.RAZORPAYX_ACCOUNT_NUMBER && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
