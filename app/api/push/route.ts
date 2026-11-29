import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/supabase-server";
import { push } from "@/lib/notify";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const u = await currentUser(); if (!u) return NextResponse.json({ ok: false }, { status: 401 });
  let s: any; try { s = await req.json(); } catch { return NextResponse.json({ ok: false }, { status: 400 }); }
  const e = s?.endpoint, p = s?.keys?.p256dh, a = s?.keys?.auth; if (typeof e !== "string" || typeof p !== "string" || typeof a !== "string") return NextResponse.json({ ok: false }, { status: 400 });
  const up = await db().from("push_subscriptions").upsert({ user_id: u.id, endpoint: e, p256dh: p, auth: a }, { onConflict: "endpoint" }); if (up.error) { console.error("[push] save failed", up.error.message); return NextResponse.json({ ok: false, error: up.error.message }, { status: 500 }); }
  return NextResponse.json({ ok: true });
}
/** Sends a real push to the signed-in user's devices and says in plain words what happened. */
export async function GET() {
  const u = await currentUser(); if (!u) return NextResponse.json({ ok: false, msg: "Please sign in first." }, { status: 401 });
  const st = await push(u.id, { title: "Jamva test alert", body: "If you can see this, order alerts reach this phone even when the app is closed.", href: "/" });
  let msg = "Sent. Check your phone's notifications now.";
  if (!st.configured) msg = "Push keys are not set on the server: " + (st.errors.join("; ") || "add NEXT_PUBLIC_VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel and redeploy.");
  else if (!st.subs) msg = "This phone is not registered for alerts yet. Tap Turn on order alerts again.";
  else if (!st.sent) msg = "Sending failed: " + st.errors.join("; ");
  return NextResponse.json({ ok: st.sent > 0, msg, ...st });
}
