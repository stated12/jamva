import Link from "next/link";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/format";
import { STATUS, CATS } from "@/lib/support";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ s?: string }> }) {
  const sp = await searchParams; let q = db().from("tickets").select("code,subject,category,status,priority,created_at,updated_at,assigned_to").order("updated_at", { ascending: false }).limit(100);
  if (sp.s === "open") q = q.not("status", "in", "(resolved,closed)"); else if (sp.s && STATUS[sp.s]) q = q.eq("status", sp.s);
  const { data } = await q; const pri: Record<string, string> = { urgent: "bg-chilli text-white", high: "bg-kesar text-white" };
  return (<div><h1 className="text-3xl">Support tickets</h1><div className="mt-3 flex flex-wrap gap-2 text-sm">{[["open", "Needs attention"], ["", "All"], ["resolved", "Resolved"], ["closed", "Closed"]].map(([k, l]) => <Link key={k} href={"/admin/support" + (k ? "?s=" + k : "")} className="chip !px-3 !py-1 hover:bg-kesar hover:text-white">{l}</Link>)}</div>
    <ul className="mt-4 space-y-2">{(data || []).map((t: any) => <li key={t.code}><Link href={"/admin/support/" + t.code} className="card block p-4 hover:bg-soft"><p className="font-extrabold">{t.subject} <span className={`chip ml-1 ${pri[t.priority] || ""}`}>{t.priority}</span></p><p className="text-xs text-muted">{t.code} · {CATS[t.category]?.[0]} · {STATUS[t.status]?.[0]} · updated {dateFmt(t.updated_at)}{t.assigned_to ? " · assigned" : ""}</p></Link></li>)}{!(data || []).length && <li className="text-muted">No tickets.</li>}</ul></div>);
}
