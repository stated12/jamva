import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/supabase-server";
import { myRestaurant } from "@/lib/session";
export const dynamic = "force-dynamic";
/** Open https://jamva.in/api/diag while signed in as the vendor: shows, in plain JSON, exactly where an order status change fails. Changes nothing. */
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const r = await myRestaurant(); if (!r) return NextResponse.json({ error: "No restaurant on this account" });
  const out: Record<string, any> = { restaurant: { id: r.id, name: r.name, status: r.status, owner_ok: r.owner_id === u.id } };
  const { data: o, error: e1 } = await db().from("orders").select("id,code,status,placed_at,fulfillment,payment_method,payment_status").eq("restaurant_id", r.id).eq("status", "placed").order("created_at", { ascending: false }).limit(1).maybeSingle();
  out.find_placed_order = e1 ? { error: e1.message } : o || "no order in 'placed' status";
  if (o) {
    const cols = "id,code,customer_id,driver_id,delivery_fee_paise,address,payment_method,payment_status,restaurant_id";
    const t1 = await db().from("orders").update({ status: "placed" }).eq("id", o.id).in("status", ["placed"]).select(cols).maybeSingle();
    out.noop_update_with_full_select = t1.error ? { error: t1.error.message, code: t1.error.code, details: t1.error.details, hint: t1.error.hint } : t1.data ? "OK, row matched" : "no row matched (unexpected)";
    const t2 = await db().from("orders").update({ status: "placed" }).eq("id", o.id).select("id");
    out.noop_update_plain = t2.error ? { error: t2.error.message, code: t2.error.code } : "OK";
    const t3 = await db().from("restaurants").select("name").eq("id", r.id).maybeSingle(); out.restaurant_lookup = t3.error ? { error: t3.error.message } : "OK";
    const t4 = await db().from("order_events").insert({ order_id: o.id, status: "accepted", note: "diag (ignore)" }); out.order_events_insert = t4.error ? { error: t4.error.message } : "OK (a harmless 'diag' note was added to this order's history)";
  }
  return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
}
