import { db } from "@/lib/db";
export type RewardSettings = { enabled: boolean; points_per_100: number; min_order_paise: number; point_value_paise: number; max_redeem_pct: number; expiry_days: number; first_order_bonus: number; referrer_bonus: number; referee_bonus: number; max_referrals: number; tier_regular: number; tier_plus: number; tier_champion: number };
const DEFAULTS: RewardSettings = { enabled: false, points_per_100: 5, min_order_paise: 10000, point_value_paise: 10, max_redeem_pct: 20, expiry_days: 365, first_order_bonus: 50, referrer_bonus: 100, referee_bonus: 50, max_referrals: 20, tier_regular: 500, tier_plus: 2000, tier_champion: 5000 };
/** If the rewards table does not exist yet (SQL 19 not run) rewards are simply off. */
export async function getSettings(): Promise<RewardSettings> {
  try { const { data, error } = await db().from("reward_settings").select("*").eq("id", 1).maybeSingle(); if (error || !data) return DEFAULTS; return { ...DEFAULTS, ...data }; } catch { return DEFAULTS; }
}
export const TIERS = ["Jamva Starter", "Jamva Regular", "Jamva Plus", "Jamva Champion"] as const;
export function tierFor(lifetime: number, s: RewardSettings) {
  const th = [0, s.tier_regular, s.tier_plus, s.tier_champion]; let i = 0; th.forEach((t, k) => { if (lifetime >= t) i = k; });
  return { name: TIERS[i], index: i, next: i < 3 ? TIERS[i + 1] : null, toNext: i < 3 ? th[i + 1] - lifetime : 0 };
}
async function insertOnce(row: Record<string, any>) {
  const { error } = await db().from("reward_ledger").insert(row);
  if (error && error.code !== "23505") { console.error("[rewards] insert failed", row.idempotency_key, error.message); return false; }
  return !error;
}
/** Writes an 'expire' row for earned points that passed their expiry date without being spent (oldest points are spent first). */
export async function settleExpiry(userId: string) {
  const { data } = await db().from("reward_ledger").select("id,kind,points,expires_at,created_at").eq("user_id", userId).order("created_at").limit(1000);
  const rows = data || []; let spent = Math.max(0, rows.filter((r: any) => r.points < 0 && r.kind !== "expire").reduce((s: number, r: any) => s - r.points, 0) - rows.filter((r: any) => r.kind === "reverse_redeem").reduce((s: number, r: any) => s + r.points, 0));
  const now = Date.now();
  for (const g of rows.filter((r: any) => r.points > 0 && r.kind !== "reverse_redeem")) {
    const use = Math.min(spent, g.points); spent -= use; const left = g.points - use;
    if (left > 0 && g.expires_at && +new Date(g.expires_at) < now) await insertOnce({ user_id: userId, kind: "expire", points: -left, note: "Points expired", idempotency_key: "expire:" + g.id });
  }
}
export async function rewardBalance(userId: string) {
  const s = await getSettings();
  const { data } = await db().from("reward_ledger").select("kind,points,expires_at").eq("user_id", userId).limit(2000);
  const rows = data || []; const sum = (f: (r: any) => boolean) => rows.filter(f).reduce((a: number, r: any) => a + r.points, 0);
  const available = Math.max(0, sum(() => true)), earned = sum((r) => ["earn", "bonus", "referral", "adjust"].includes(r.kind) && r.points > 0) + sum((r) => r.kind === "reverse_earn");
  const redeemed = -sum((r) => r.kind === "redeem") - sum((r) => r.kind === "reverse_redeem");
  const soon = Date.now() + 30 * 864e5; const expiring = rows.filter((r: any) => r.points > 0 && r.expires_at && +new Date(r.expires_at) < soon).reduce((a: number, r: any) => a + r.points, 0);
  return { available, earned: Math.max(0, earned), redeemed: Math.max(0, redeemed), expiringSoon: Math.min(expiring, available), tier: tierFor(Math.max(0, earned), s), settings: s };
}
/** How many points can be used on an item total, and what they are worth. */
export function maxRedeem(subtotalPaise: number, available: number, s: RewardSettings) {
  if (!s.enabled || s.point_value_paise <= 0) return { points: 0, paise: 0 };
  const capPaise = Math.floor((subtotalPaise * s.max_redeem_pct) / 100); const points = Math.min(available, Math.floor(capPaise / s.point_value_paise));
  return { points: Math.max(0, points), paise: Math.max(0, points) * s.point_value_paise };
}
const code = (id: string) => "J" + id.replace(/-/g, "").slice(0, 7).toUpperCase();
export async function myReferralCode(userId: string) {
  const { data } = await db().from("profiles").select("referral_code").eq("id", userId).maybeSingle(); if (data?.referral_code) return data.referral_code as string;
  const c = code(userId); await db().from("profiles").update({ referral_code: c }).eq("id", userId); return c;
}
/** Called when an order is delivered. Idempotent: running it twice never pays twice. */
export async function awardForDelivered(orderId: string) {
  try {
    const s = await getSettings(); if (!s.enabled) return;
    const { data: o } = await db().from("orders").select("id,customer_id,status,subtotal_paise,reward_discount_paise").eq("id", orderId).maybeSingle(); if (!o || o.status !== "delivered") return;
    const base = o.subtotal_paise - (o.reward_discount_paise || 0); const exp = new Date(Date.now() + s.expiry_days * 864e5).toISOString();
    if (base >= s.min_order_paise) { const pts = Math.floor((base * s.points_per_100) / 10000); if (pts > 0) await insertOnce({ user_id: o.customer_id, kind: "earn", points: pts, order_id: o.id, note: "Points for your order", expires_at: exp, idempotency_key: "earn:" + o.id }); }
    const { count } = await db().from("orders").select("id", { count: "exact", head: true }).eq("customer_id", o.customer_id).eq("status", "delivered");
    if ((count || 0) !== 1) return; // bonuses only on the very first delivered order
    if (s.first_order_bonus > 0) await insertOnce({ user_id: o.customer_id, kind: "bonus", points: s.first_order_bonus, order_id: o.id, note: "First order bonus", expires_at: exp, idempotency_key: "first:" + o.customer_id });
    const { data: p } = await db().from("profiles").select("referred_by").eq("id", o.customer_id).maybeSingle();
    if (p?.referred_by && p.referred_by !== o.customer_id) {
      const { count: n } = await db().from("reward_ledger").select("id", { count: "exact", head: true }).eq("user_id", p.referred_by).eq("kind", "referral");
      if (s.referee_bonus > 0) await insertOnce({ user_id: o.customer_id, kind: "referral", points: s.referee_bonus, order_id: o.id, note: "Welcome bonus from a friend's code", expires_at: exp, idempotency_key: "refe:" + o.customer_id });
      if (s.referrer_bonus > 0 && (n || 0) < s.max_referrals) await insertOnce({ user_id: p.referred_by, kind: "referral", points: s.referrer_bonus, order_id: o.id, note: "A friend you referred placed their first order", expires_at: exp, idempotency_key: "refr:" + o.customer_id });
    }
  } catch (e: any) { console.error("[rewards] award failed", orderId, e?.message); }
}
/** Cancelled or rejected order: give back the points the customer used. */
export async function returnRedeemed(orderId: string) {
  try {
    const { data: o } = await db().from("orders").select("id,customer_id,reward_points_used,status").eq("id", orderId).maybeSingle(); if (!o || !(o.reward_points_used > 0) || !["cancelled", "rejected"].includes(o.status)) return;
    await insertOnce({ user_id: o.customer_id, kind: "reverse_redeem", points: o.reward_points_used, order_id: o.id, note: "Points returned (order not completed)", expires_at: new Date(Date.now() + 90 * 864e5).toISOString(), idempotency_key: "revred:" + o.id });
  } catch (e: any) { console.error("[rewards] return failed", orderId, e?.message); }
}
/** Refunded order: take back the points it earned. */
export async function reverseEarn(orderId: string) {
  try {
    const { data: e } = await db().from("reward_ledger").select("user_id,points").eq("idempotency_key", "earn:" + orderId).maybeSingle(); if (!e) return;
    await insertOnce({ user_id: e.user_id, kind: "reverse_earn", points: -e.points, order_id: orderId, note: "Order refunded", idempotency_key: "revearn:" + orderId });
  } catch (e: any) { console.error("[rewards] reverse failed", orderId, e?.message); }
}
/** Safety net for orders cancelled by the database job: returns any points still held. */
export async function returnStaleRedeems() {
  try { const { data } = await db().from("orders").select("id").gt("reward_points_used", 0).in("status", ["cancelled", "rejected"]).order("created_at", { ascending: false }).limit(50); for (const o of data || []) await returnRedeemed(o.id); } catch { /* rewards table may not exist yet */ }
}
