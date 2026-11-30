import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dateFmt } from "@/lib/format";
import { replyTicket, closeTicket } from "../actions";
import { CATS, STATUS } from "@/lib/support";
import { getT } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
export const dynamic = "force-dynamic";
export default async function Page({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ e?: string }> }) {
  const { code } = await params; const sp = await searchParams; const { lang } = await getT(); const L = (a: Tri) => pick(lang, a); const me = await requireUser("/support/" + code);
  const { data: t } = await db().from("tickets").select("*").eq("code", code).maybeSingle(); if (!t || t.user_id !== me.id) notFound();
  const { data: ms } = await db().from("ticket_messages").select("id,author_role,body,created_at").eq("ticket_id", t.id).eq("internal", false).order("created_at"); // internal notes never leave the server
  return (<div className="wrap max-w-2xl py-8"><Link href="/support" className="text-sm font-bold underline">← {L(["All requests", "सभी अनुरोध", "બધી વિનંતીઓ"])}</Link><h1 className="mt-2 text-3xl">{t.subject}</h1><p className="text-sm text-muted">{t.code} · {L(CATS[t.category] || CATS.other)} · <b>{L(STATUS[t.status] || STATUS.open)}</b></p>
    {sp.e && <p className="mt-3 rounded-xl bg-soft p-3 text-sm font-semibold text-chilli">{L(["Please write a short message.", "कृपया छोटा संदेश लिखें।", "કૃપા કરીને ટૂંકો સંદેશ લખો."])}</p>}
    <ul className="mt-5 space-y-3">{(ms || []).map((m: any) => <li key={m.id} className={`rounded-2xl p-4 text-sm ${m.author_role === "admin" ? "bg-leaf-soft" : "bg-soft"}`}><p className="text-xs font-bold text-muted">{m.author_role === "admin" ? "Jamva" : L(["You", "आप", "તમે"])} · {dateFmt(m.created_at)}</p><p className="mt-1 whitespace-pre-wrap">{m.body}</p></li>)}</ul>
    {t.status !== "closed" ? <><form action={replyTicket} className="card mt-5 space-y-3 p-5"><input type="hidden" name="code" value={t.code} /><textarea name="body" required rows={3} maxLength={2000} placeholder={L(["Write a reply", "जवाब लिखें", "જવાબ લખો"])} className="input" /><button className="btn btn-primary">{L(["Send reply", "जवाब भेजें", "જવાબ મોકલો"])}</button></form>
      <form action={closeTicket} className="mt-3"><input type="hidden" name="code" value={t.code} /><button className="text-sm font-bold underline">{L(["Mark as solved and close", "हल हो गया, बंद करें", "ઉકેલાઈ ગયું, બંધ કરો"])}</button></form></> : <p className="mt-5 text-sm text-muted">{L(["This request is closed. Reply above to reopen it.", "यह अनुरोध बंद है। दोबारा खोलने के लिए जवाब दें।", "આ વિનંતી બંધ છે. ફરી ખોલવા જવાબ આપો."])}</p>}
    {t.status === "closed" && <form action={replyTicket} className="card mt-3 space-y-3 p-5"><input type="hidden" name="code" value={t.code} /><textarea name="body" required rows={3} maxLength={2000} className="input" /><button className="btn btn-dark">{L(["Reopen with a reply", "जवाब के साथ दोबारा खोलें", "જવાબ સાથે ફરી ખોલો"])}</button></form>}</div>);
}
