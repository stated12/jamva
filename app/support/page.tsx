import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { dateFmt } from "@/lib/format";
import { createTicket } from "./actions";
import { CATS, STATUS } from "@/lib/support";
import { getT } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
export const metadata = { title: "Help and support" };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams; const { lang } = await getT(); const L = (a: Tri) => pick(lang, a); const me = await requireUser("/support");
  const { data: ts } = await db().from("tickets").select("code,subject,category,status,updated_at").eq("user_id", me.id).order("updated_at", { ascending: false }).limit(50);
  const msg: Record<string, string> = { invalid: "Please choose a topic and describe the problem (a few words for the title, a sentence or two below).", rate: "Too many requests. Please try again later.", save: "Could not save your request. Please try again." };
  return (<div className="wrap max-w-2xl py-8"><h1 className="text-4xl">{L(["Help and support", "सहायता", "સહાય"])}</h1><p className="mt-2 text-muted">{L(["Tell us what went wrong and we will reply here and in your notifications. For an emergency call 108 (medical) or 112.", "बताइए क्या गड़बड़ हुई। हम यहीं और आपकी सूचनाओं में जवाब देंगे। आपातकाल में 108 (मेडिकल) या 112 पर कॉल करें।", "શું ખોટું થયું તે જણાવો. અમે અહીં અને તમારી સૂચનાઓમાં જવાબ આપીશું. કટોકટીમાં 108 (મેડિકલ) અથવા 112 પર કૉલ કરો."])}</p>
    {sp.e && <p className="mt-4 rounded-xl bg-soft p-3 text-sm font-semibold text-chilli">{msg[sp.e] || msg.save}</p>}
    <form action={createTicket} className="card mt-5 space-y-3 p-5"><h2 className="text-2xl">{L(["New request", "नया अनुरोध", "નવી વિનંતી"])}</h2>
      <div><label className="label">{L(["Topic", "विषय", "વિષય"])}</label><select name="category" className="input" required defaultValue="">{<option value="" disabled>{L(["Choose", "चुनें", "પસંદ કરો"])}</option>}{Object.entries(CATS).map(([k, v]) => <option key={k} value={k}>{L(v)}</option>)}</select></div>
      <div><label className="label">{L(["Order number (if it is about an order)", "ऑर्डर नंबर (अगर ऑर्डर के बारे में है)", "ઓર્ડર નંબર (જો ઓર્ડર વિશે હોય)"])}</label><input name="order_code" maxLength={20} placeholder="JV2611300000" className="input" /></div>
      <div><label className="label">{L(["Title", "शीर्षक", "શીર્ષક"])}</label><input name="subject" required maxLength={120} className="input" /></div>
      <div><label className="label">{L(["What happened?", "क्या हुआ?", "શું થયું?"])}</label><textarea name="body" required rows={4} maxLength={2000} className="input" /></div>
      <button className="btn btn-primary">{L(["Send", "भेजें", "મોકલો"])}</button></form>
    <h2 className="mt-8 text-2xl">{L(["Your requests", "आपके अनुरोध", "તમારી વિનંતીઓ"])}</h2><ul className="mt-3 space-y-2">{(ts || []).map((t: any) => <li key={t.code}><Link href={"/support/" + t.code} className="card block p-4 hover:bg-soft"><p className="font-extrabold">{t.subject}</p><p className="text-xs text-muted">{t.code} · {L(CATS[t.category] || CATS.other)} · {L(STATUS[t.status] || STATUS.open)} · {dateFmt(t.updated_at)}</p></Link></li>)}{!(ts || []).length && <li className="text-sm text-muted">{L(["No requests yet.", "अभी कोई अनुरोध नहीं।", "હજી કોઈ વિનંતી નથી."])}</li>}</ul></div>);
}
