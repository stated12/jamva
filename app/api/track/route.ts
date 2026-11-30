import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getProfile } from "@/lib/session";
export const dynamic = "force-dynamic";
/** Rider position for one order. Allowed only for the customer, the store owner or an admin, and only while the order is in progress. Coordinates older than 90 s are reported as "stale", never as live. */
export async function GET(req: Request) {
  const p = await getProfile(); if (!p) return NextResponse.json({ ok: false }, { status: 401 });
  const id = new URL(req.url).searchParams.get("order") || ""; if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ ok: false }, { status: 400 });
  const { data: o } = await db().from("orders").select("id,status,customer_id,driver_id,restaurants:jm_restaurants(owner_id),drivers:jm_drivers(name,phone)").eq("id", id).maybeSingle();
  if (!o) return NextResponse.json({ ok: false }, { status: 404 });
  const allowed = p.role === "admin" || o.customer_id === p.id || (o as any).restaurants?.owner_id === p.id; if (!allowed) return NextResponse.json({ ok: false }, { status: 403 });
  if (!o.driver_id || !["accepted", "preparing", "ready", "picked_up"].includes(o.status)) return NextResponse.json({ ok: true, state: "none", status: o.status });
  const { data: loc } = await db().from("driver_locations").select("lat,lng,accuracy,updated_at").eq("order_id", id).maybeSingle();
  if (!loc) return NextResponse.json({ ok: true, state: "waiting", status: o.status, driver: (o as any).drivers?.name || null });
  const age = Math.round((Date.now() - +new Date(loc.updated_at)) / 1000);
  return NextResponse.json({ ok: true, state: age > 90 ? "stale" : "live", ageSec: age, lat: loc.lat, lng: loc.lng, accuracy: loc.accuracy, updated_at: loc.updated_at, status: o.status, driver: (o as any).drivers?.name || null }, { headers: { "Cache-Control": "no-store" } });
}
