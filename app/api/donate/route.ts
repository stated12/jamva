import { NextResponse } from "next/server";
import { allow } from "@/lib/ratelimit";
import { clean } from "@/lib/format";
import { createDonationPayment } from "@/lib/payments";
export const dynamic = "force-dynamic";
/** Starts a Rider Care Fund donation. Open to visitors; limited per IP. */
export async function POST(req: Request) {
  if (!(await allow("donate", 10, 3600))) return NextResponse.json({ ok: false, error: "rate" }, { status: 429 });
  let b: any; try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: "bad" }, { status: 400 }); }
  const r = await createDonationPayment(Number(b.amount), clean(b.name, 60), clean(b.note, 200));
  return NextResponse.json(r, { status: r.ok ? 200 : r.error === "range" ? 400 : 503 });
}
