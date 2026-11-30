import { db } from "@/lib/db";
import { todayIST } from "@/lib/format";
/**
 * What Jamva owes one store. Zero commission: the store keeps 100% of the item price.
 * Counted only for DELIVERED orders that are paid online (Jamva holds that money), and only up to the end of
 * yesterday (IST) so every day is closed before it is paid. Cash orders are settled by hand with an adjustment.
 */
export async function merchantBalance(restaurantId: string) {
  const today = todayIST(); const cutoff = new Date(`${today}T00:00:00+05:30`).toISOString();
  const [{ data: done }, { data: led }] = await Promise.all([
    db().from("orders").select("subtotal_paise,delivered_at,payment_method,payment_status,address").eq("restaurant_id", restaurantId).eq("status", "delivered"),
    db().from("merchant_ledger").select("kind,amount_paise,status").eq("restaurant_id", restaurantId),
  ]);
  const all = done || []; const online = all.filter((o: any) => o.payment_method === "online" && o.payment_status === "paid");
  const todayAll = all.filter((o: any) => o.delivered_at && o.delivered_at >= cutoff); const deliveredToday = { count: todayAll.length, subtotal: todayAll.reduce((s: number, o: any) => s + o.subtotal_paise, 0) };
  const eligible = online.filter((o: any) => o.delivered_at && o.delivered_at < cutoff).reduce((s: number, o: any) => s + o.subtotal_paise, 0);
  const today_ = online.filter((o: any) => !o.delivered_at || o.delivered_at >= cutoff).reduce((s: number, o: any) => s + o.subtotal_paise, 0);
  const rows = led || [];
  const adj = rows.filter((l: any) => l.kind === "adjustment").reduce((s: number, l: any) => s + l.amount_paise, 0);
  const paid = rows.filter((l: any) => l.kind === "payout" && l.status === "paid").reduce((s: number, l: any) => s + l.amount_paise, 0);
  const pending = rows.filter((l: any) => l.kind === "payout" && l.status === "pending").reduce((s: number, l: any) => s + l.amount_paise, 0);
  return { deliveredToday, eligible, today: today_, adjustments: adj, paid, pending, payable: eligible + adj - paid - pending };
}
export const razorpayXReady = () => !!(process.env.RAZORPAYX_ACCOUNT_NUMBER && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
