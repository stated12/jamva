import { db } from "@/lib/db";
import { rupees, dateFmt } from "@/lib/format";
export const dynamic = "force-dynamic";
export default async function Page() {
  const { data, error } = await db().from("payments").select("amount_paise,donor_name,donor_note,paid_at,razorpay_payment_id").eq("purpose", "donation").eq("status", "paid").order("paid_at", { ascending: false }).limit(200);
  const total = (data || []).reduce((s: number, d: any) => s + d.amount_paise, 0);
  return (<div><h1 className="text-3xl">Rider Care Fund</h1>{error && <p className="mt-2 rounded-xl bg-soft p-3 text-sm font-semibold text-chilli">{error.message}. Run 09_donations.sql in Supabase.</p>}
    <p className="mt-2 text-lg">Total received: <b>{rupees(total)}</b> from {(data || []).length} donation{(data || []).length === 1 ? "" : "s"}</p>
    <ul className="mt-4 space-y-2">{(data || []).map((d: any) => <li key={d.razorpay_payment_id} className="card p-3 text-sm"><b>{rupees(d.amount_paise)}</b> · {d.donor_name || "Anonymous"} · {d.paid_at ? dateFmt(d.paid_at) : ""}{d.donor_note && <p className="mt-1 text-muted">&ldquo;{d.donor_note}&rdquo;</p>}</li>)}</ul></div>);
}
