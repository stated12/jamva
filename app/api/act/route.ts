import { NextResponse } from "next/server";
import { orderAction } from "@/app/partner/actions";
import { restaurantDecision, driverDecision } from "@/app/admin/actions";
export const dynamic = "force-dynamic";
const FN: Record<string, (fd: FormData) => Promise<any>> = { order: orderAction, restaurant: restaurantDecision, driver: driverDecision };
/** Runs an order / approval button and reports the outcome as plain JSON, so the page can always show what happened. */
export async function POST(req: Request) {
  let b: any; try { b = await req.json(); } catch { return NextResponse.json({ ok: false, msg: "Bad request" }, { status: 400 }); }
  const fn = FN[String(b?.fn)]; if (!fn) return NextResponse.json({ ok: false, msg: "Unknown action" }, { status: 400 });
  const fd = new FormData(); for (const k of ["id", "act", "note"]) if (typeof b[k] === "string") fd.set(k, b[k]);
  try { await fn(fd); return NextResponse.json({ ok: true, msg: "Done" }); }
  catch (e: any) {
    const d = String(e?.digest || "");
    if (d.startsWith("NEXT_REDIRECT")) {
      const url = d.split(";")[2] || ""; const m = url.match(/[?&]err=([^&]*)/);
      if (m) return NextResponse.json({ ok: false, msg: decodeURIComponent(m[1]) });
      if (url.startsWith("/login") || url === "/") return NextResponse.json({ ok: false, msg: "You are signed out or not allowed. Please sign in again." }, { status: 401 });
      return NextResponse.json({ ok: true, msg: "Done" });
    }
    console.error("[act]", b?.fn, e?.message || e);
    return NextResponse.json({ ok: false, msg: String(e?.message || "Something went wrong").slice(0, 200) }, { status: 500 });
  }
}
