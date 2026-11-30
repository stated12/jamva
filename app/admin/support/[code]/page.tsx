import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { dateFmt } from "@/lib/format";
import { STATUS, STATUSES, PRIORITIES, CATS } from "@/lib/support";
import { ticketUpdate } from "../../actions";
import AdminFlash from "@/components/AdminFlash";
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ err?: string; ok?: string }> }) {
  const { code } = await params; const sp = await searchParams;
  const { data: t } = await db().from("tickets").select("*").eq("code", code).maybeSingle(); if (!t) notFound();
  const { data: ms } = await db().from("ticket_messages").select("id,author_role,body,internal,created_at").eq("ticket_id", t.id).order("created_at");
  const { data: p } = await db().from("profiles").select("full_name,phone").eq("id", t.user_id).maybeSingle();
  const { data: o } = t.order_id ? await db().from("orders").select("code,status,total_paise").eq("id", t.order_id).maybeSingle() : { data: null };
  const hrs = t.resolved_at ? Math.round((+new Date(t.resolved_at) - +new Date(t.created_at)) / 36e5 * 10) / 10 : null;
  return (<div><Link href="/admin/support" className="text-sm font-bold underline">← All tickets</Link><h1 className="mt-2 text-3xl">{t.subject}</h1><div className="mt-2"><AdminFlash err={sp.err} ok={sp.ok} /></div>
    <p className="text-sm text-muted">{t.code} · {CATS[t.category]?.[0]} · opened {dateFmt(t.created_at)} · {p?.full_name || "—"} {p?.phone ? <a className="underline" href={"tel:" + p.phone}>{p.phone}</a> : null}{o ? <> · order <Link className="underline" href="/admin/orders">{o.code}</Link> ({o.status})</> : null}{hrs != null ? ` · resolved in ${hrs} h` : ""}</p>
    <ul className="mt-4 space-y-3">{(ms || []).map((m: any) => <li key={m.id} className={`rounded-2xl p-4 text-sm ${m.internal ? "border-2 border-dashed border-kesar bg-cream" : m.author_role === "admin" ? "bg-leaf-soft" : "bg-soft"}`}><p className="text-xs font-bold text-muted">{m.internal ? "INTERNAL NOTE (hidden from the user)" : m.author_role === "admin" ? "Jamva" : "Customer"} · {dateFmt(m.created_at)}</p><p className="mt-1 whitespace-pre-wrap">{m.body}</p></li>)}</ul>
    <form action={ticketUpdate} className="card mt-5 space-y-3 p-5"><input type="hidden" name="code" value={t.code} /><textarea name="body" rows={3} maxLength={2000} placeholder="Reply to the customer, or tick Internal note" className="input" /><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="internal" className="h-4 w-4" /> Internal note (only admins see it)</label>
      <div className="flex flex-wrap gap-2"><select name="status" defaultValue={t.status} className="input !w-auto">{STATUSES.map((s) => <option key={s} value={s}>{STATUS[s][0]}</option>)}</select><select name="priority" defaultValue={t.priority} className="input !w-auto">{PRIORITIES.map((s) => <option key={s} value={s}>{s}</option>)}</select><label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="assign" value="me" className="h-4 w-4" /> Assign to me</label></div>
      <button className="btn btn-primary">Save</button><p className="text-xs text-muted">Use "Waiting for your reply" to ask for more information. Refunds: open the order in Orders. The customer is notified of replies and status changes, never of internal notes.</p></form></div>);
}
