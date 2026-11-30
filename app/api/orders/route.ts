import { isOpenNow } from "@/lib/hours";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { findArea } from "@/lib/data";
import { currentUser } from "@/lib/supabase-server";
import { allow } from "@/lib/ratelimit";
import { getFees, quote } from "@/lib/pricing";
import { clean, isPhone, normPhone, todayIST } from "@/lib/format";
import { returnRedeemed, settleExpiry, rewardBalance, maxRedeem, getSettings } from "@/lib/rewards";
import { announceNewOrder } from "@/lib/orders";
import { createOrderPayment } from "@/lib/payments";
export const dynamic = "force-dynamic";
const AMD = { minLat: 22.85, maxLat: 23.25, minLng: 72.35, maxLng: 72.75 };
export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return NextResponse.json({ ok: false, error: "login" }, { status: 401 });
  if (!(await allow("order", 12, 600, u.id))) return NextResponse.json({ ok: false, error: "rate" }, { status: 429 });
  let b: any; try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "bad" }, { status: 400 }); }
  const t = todayIST();
  const { data: r } = await db().from("restaurants").select("*, areas:jm_areas(lat,lng)").eq("slug", String(b.restaurant || "")).eq("status", "approved").or(`trial_until.gte.${t},listing_paid_until.gte.${t}`).maybeSingle();
  if (!r) return NextResponse.json({ ok: false, error: "restaurant" }, { status: 404 });
  if (!isOpenNow(r)) return NextResponse.json({ ok: false, error: "closed" }, { status: 409 });
  const want: { id: string; qty: number }[] = (Array.isArray(b.items) ? b.items : []).slice(0, 60).map((x: any) => ({ id: String(x.id), qty: Math.min(20, Math.max(1, Math.floor(Number(x.qty) || 0))) })).filter((x: any) => x.qty > 0);
  if (!want.length) return NextResponse.json({ ok: false, error: "empty" }, { status: 400 });
  const { data: items } = await db().from("menu_items").select("*").eq("restaurant_id", r.id).eq("is_available", true).in("id", want.map((x) => x.id));
  const byId = new Map<string, any>((items || []).map((i: any) => [i.id, i]));
  if (want.some((w) => !byId.has(w.id))) return NextResponse.json({ ok: false, error: "unavailable" }, { status: 409 });
  const subtotal = want.reduce((s, w) => s + byId.get(w.id).price_paise * w.qty, 0);
  if (subtotal < (r.min_order_paise || 0)) return NextResponse.json({ ok: false, error: "min", min: r.min_order_paise }, { status: 409 });
  const pickup = b.fulfillment === "pickup"; if (pickup && r.pickup_enabled === false) return NextResponse.json({ ok: false, error: "pickup_off" }, { status: 409 });
  const a = b.address || {}; const phone = normPhone(clean(b.phone, 20)); if (!isPhone(phone)) return NextResponse.json({ ok: false, error: "phone" }, { status: 400 });
  const fees = await getFees(); let q: any, address: any;
  if (pickup) { // self pickup: no delivery, no delivery fee, no GST on a fee that does not exist
    q = { ok: true, deliveryPaise: 0, gstPaise: 0, totalPaise: subtotal, distance: null, eta: 20 };
    address = { line1: `Self pickup at ${r.name}`, landmark: "", area: "", areaSlug: "", pincode: "", pickup: true, lat: r.lat || null, lng: r.lng || null };
  } else {
    const line1 = clean(a.line1, 200); if (line1.length < 5) return NextResponse.json({ ok: false, error: "address" }, { status: 400 });
    const area = await findArea(String(a.areaSlug || ""));
    let lat = Number(a.lat), lng = Number(a.lng);
    if (!(lat > AMD.minLat && lat < AMD.maxLat && lng > AMD.minLng && lng < AMD.maxLng)) { if (!area) return NextResponse.json({ ok: false, error: "area" }, { status: 400 }); lat = area.lat; lng = area.lng; }
    const from = r.lat && r.lng ? { lat: r.lat, lng: r.lng } : r.areas ? { lat: r.areas.lat, lng: r.areas.lng } : null;
    if (!from) return NextResponse.json({ ok: false, error: "restaurant_location" }, { status: 409 });
    q = quote(fees, from, { lat, lng }, subtotal);
    if (!q.ok) return NextResponse.json({ ok: false, error: "far", distance: q.distance, max: fees.max_km }, { status: 409 });
    address = { line1, landmark: clean(a.landmark, 120), area: area?.name || "", areaSlug: area?.slug || "", pincode: clean(a.pincode, 8), lat, lng };
  }
  const method = b.method === "cod" ? "cod" : "online";
  if (method === "cod" && !fees.cod_enabled) return NextResponse.json({ ok: false, error: "cod_off" }, { status: 409 });
  if (method === "online" && !fees.online_enabled) return NextResponse.json({ ok: false, error: "online_off" }, { status: 409 });
  if (want.some((w) => byId.get(w.id)?.rx_required)) return NextResponse.json({ ok: false, error: "rx" }, { status: 409 });
  const reserved: { id: string; qty: number }[] = []; const giveBack = async () => { for (const x of reserved) await db().rpc("return_stock", { p_item: x.id, p_qty: x.qty }); };
  for (const w of want) { const i = byId.get(w.id); if (i.stock_qty == null) continue; const { data: got, error: se } = await db().rpc("take_stock", { p_item: i.id, p_qty: w.qty }); if (se || !got) { await giveBack(); return NextResponse.json({ ok: false, error: "stock", item: i.name }, { status: 409 }); } reserved.push(w); }
  let rwPts = 0, rwPaise = 0, rwKey = "";
  if (b.redeem === true) { try { const rs = await getSettings(); if (rs.enabled) { await settleExpiry(u.id); const bal = await rewardBalance(u.id); const m = maxRedeem(subtotal, bal.available, rs); if (m.points > 0) { rwKey = "redeem:" + crypto.randomUUID(); const { data: okr } = await db().rpc("redeem_points", { p_user: u.id, p_points: m.points, p_key: rwKey }); if (okr) { rwPts = m.points; rwPaise = m.paise; } } } } catch (e: any) { console.error("[rewards] redeem failed", e?.message); } }
  const giveBackPts = async () => { if (rwPts > 0) await db().from("reward_ledger").insert({ user_id: u.id, kind: "reverse_redeem", points: rwPts, note: "Points returned (order not placed)", idempotency_key: "revred:" + rwKey }); };
  // One database transaction: order, items, first event and profile update succeed or fail together. The order code is allocated collision-free inside it.
  const { data: o, error } = await db().rpc("place_order", {
    p_order: { customer_id: u.id, restaurant_id: r.id, status: method === "cod" ? "placed" : "pending_payment", payment_method: method, payment_status: method === "cod" ? "cod_due" : "pending",
      subtotal_paise: subtotal, delivery_fee_paise: q.deliveryPaise, delivery_gst_paise: q.gstPaise, total_paise: q.totalPaise - rwPaise, distance_km: q.distance, eta_minutes: (r.prep_minutes || 25) + q.eta - 20,
      address, customer_name: clean(b.name, 80), customer_phone: phone, notes: clean(b.notes, 300) || null, placed_at: method === "cod" ? new Date().toISOString() : null, ...(pickup ? { fulfillment: "pickup" } : {}) },
    p_items: want.map((w) => { const i = byId.get(w.id); return { item_id: i.id, name: i.name, price_paise: i.price_paise, qty: w.qty, is_veg: i.is_veg }; }),
  });
  let order = o;
  if (error && /could not find the function|PGRST202|place_order/i.test(`${error.code} ${error.message}`)) {
    // 05_hardening.sql not applied yet: use the previous (non-transactional) path so ordering keeps working. Run 05_hardening.sql to switch to the safe path.
    const ins = await db().from("orders").insert({ customer_id: u.id, restaurant_id: r.id, status: method === "cod" ? "placed" : "pending_payment", payment_method: method, payment_status: method === "cod" ? "cod_due" : "pending",
      subtotal_paise: subtotal, delivery_fee_paise: q.deliveryPaise, delivery_gst_paise: q.gstPaise, total_paise: q.totalPaise - rwPaise, distance_km: q.distance, eta_minutes: (r.prep_minutes || 25) + q.eta - 20,
      address, customer_name: clean(b.name, 80), customer_phone: phone, notes: clean(b.notes, 300) || null, placed_at: method === "cod" ? new Date().toISOString() : null, ...(pickup ? { fulfillment: "pickup" } : {}) }).select("*").single();
    order = ins.data;
    if (order) {
      const it = await db().from("order_items").insert(want.map((w) => { const i = byId.get(w.id); return { order_id: order.id, item_id: i.id, name: i.name, price_paise: i.price_paise, qty: w.qty, is_veg: i.is_veg }; }));
      if (it.error) { await db().from("orders").delete().eq("id", order.id); order = null; }
      else { await db().from("order_events").insert({ order_id: order.id, status: order.status, note: method === "cod" ? "Cash on delivery" : "Waiting for payment" }); await db().from("profiles").update({ phone, full_name: clean(b.name, 80) || undefined }).eq("id", u.id); }
    }
  } else if (error) console.error("[order] place_order failed:", error.message);
  if (!order) { await giveBack(); await giveBackPts(); return NextResponse.json({ ok: false, error: "save" }, { status: 500 }); }
  if (rwPts > 0) { await db().from("orders").update({ reward_points_used: rwPts, reward_discount_paise: rwPaise }).eq("id", order.id); await db().from("reward_ledger").update({ order_id: order.id }).eq("idempotency_key", rwKey); }
  if (method === "cod") { await announceNewOrder({ ...order, restaurants: r }); return NextResponse.json({ ok: true, code: order.code }); }
  const pay = await createOrderPayment(order, u.id);
  if (!pay.ok) { await giveBack(); await db().from("orders").update({ status: "cancelled", cancel_reason: "Payment unavailable" }).eq("id", order.id); await returnRedeemed(order.id); return NextResponse.json({ ok: false, error: "unavailable" }, { status: 503 }); }
  return NextResponse.json({ ...pay, code: order.code, name: clean(b.name, 80), phone });
}
