import { redirect } from "next/navigation";
import { db } from "./db";
import { notify } from "./notify";
import { rupees } from "./format";
import { setting } from "./pricing";
import { currentUser } from "./supabase-server";
import { requireUser } from "./session";

export type DriverCfg = { pay_percent: number; min_pay: number; max_active: number; offer_nearest?: number; offer_radius_km?: number };
export const getDriverCfg = () => setting<DriverCfg>("driver", { pay_percent: 100, min_pay: 20, max_active: 2, offer_nearest: 5, offer_radius_km: 8 });
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => { const R = 6371, r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
/** Rider pay for one order in paise: a share of the delivery fee (before GST), never below the minimum. */
export function riderPay(deliveryFeePaise: number, cfg: DriverCfg): number {
  return Math.max(Math.round((cfg.min_pay || 0) * 100), Math.round((deliveryFeePaise * (cfg.pay_percent || 0)) / 100));
}
export const ACTIVE_STATUSES = ["accepted", "preparing", "ready", "picked_up"];

export async function myDriver() {
  const u = await currentUser(); if (!u) return null;
  const { data } = await db().from("drivers").select("*").eq("user_id", u.id).maybeSingle();
  return data || null;
}
/** Signed-in rider with a driver record (any status). Sends everyone else to sign in or to the rider sign-up. */
export async function requireDriver() {
  const p = await requireUser("/driver"); const d = await myDriver();
  if (!d) redirect("/driver/register");
  return { p, d };
}
/** Tell online, approved riders that a delivery can be taken. Skipped quietly if there are none. */
export async function announceToDrivers(o: { id: string; code: string; delivery_fee_paise: number; restaurants?: { name?: string } | null; address?: { area?: string } | null }) {
  try {
    const cfg = await getDriverCfg();
    const { data: ds0 } = await db().from("drivers").select("id,user_id,last_lat,last_lng,last_pos_at").eq("status", "active").eq("is_online", true).limit(200);
    const { data: ord } = await db().from("orders").select("declined_drivers,restaurants:jm_restaurants(lat,lng)").eq("id", o.id).maybeSingle();
    const declined: string[] = (ord as any)?.declined_drivers || []; const shop = (ord as any)?.restaurants;
    // Nearest riders first (fresh position within the radius), then riders who have not shared a position. Everyone can still see the open delivery in the app.
    const fresh = Date.now() - 30 * 60 * 1000; let ds = (ds0 || []).filter((d: any) => !declined.includes(d.id));
    if (shop?.lat && shop?.lng) {
      const near = ds.filter((d: any) => d.last_lat != null && d.last_pos_at && +new Date(d.last_pos_at) > fresh).map((d: any) => ({ d, k: km({ lat: shop.lat, lng: shop.lng }, { lat: d.last_lat, lng: d.last_lng }) })).filter((x: any) => x.k <= (cfg.offer_radius_km || 8)).sort((a: any, b: any) => a.k - b.k).slice(0, cfg.offer_nearest || 5).map((x: any) => x.d);
      const unknown = ds.filter((d: any) => d.last_lat == null || !d.last_pos_at || +new Date(d.last_pos_at) <= fresh);
      ds = [...near, ...unknown];
    }
    ds = ds.slice(0, 60);
    const pay = rupees(riderPay(o.delivery_fee_paise, cfg));
    await Promise.allSettled((ds || []).filter((d: any) => d.user_id).map((d: any) => notify(d.user_id, { title: [`New delivery ${o.code}: earn ${pay}`, `नई डिलीवरी ${o.code}: कमाई ${pay}`, `નવી ડિલિવરી ${o.code}: કમાણી ${pay}`], body: [`${o.restaurants?.name || "Restaurant"} to ${o.address?.area || "customer"}. Tap to take it.`, `${o.restaurants?.name || "रेस्टोरेंट"} से ${o.address?.area || "ग्राहक"} तक। लेने के लिए टैप करें।`, `${o.restaurants?.name || "રેસ્ટોરન્ટ"} થી ${o.address?.area || "ગ્રાહક"} સુધી. લેવા માટે ટૅપ કરો.`], href: "/driver" })));
  } catch { /* never block an order */ }
}
/** Earnings and cash position for one rider (all amounts in paise). */
export async function driverBalance(driverId: string) {
  const [{ data: done }, { data: led }] = await Promise.all([
    db().from("orders").select("driver_pay_paise,total_paise,payment_method,payment_status").eq("driver_id", driverId).eq("status", "delivered"),
    db().from("driver_ledger").select("kind,amount_paise").eq("driver_id", driverId),
  ]);
  const earned = (done || []).reduce((s: number, o: any) => s + (o.driver_pay_paise || 0), 0);
  const cash = (done || []).filter((o: any) => o.payment_method === "cod").reduce((s: number, o: any) => s + (o.total_paise || 0), 0);
  const paid = (led || []).filter((l: any) => l.kind === "payout").reduce((s: number, l: any) => s + l.amount_paise, 0);
  const deposited = (led || []).filter((l: any) => l.kind === "cash_deposit").reduce((s: number, l: any) => s + l.amount_paise, 0);
  return { deliveries: (done || []).length, earned, paid, payable: earned - paid, cash, deposited, cashHeld: cash - deposited };
}
