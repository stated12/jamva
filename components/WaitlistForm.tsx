import { joinWaitlist } from "@/app/actions";
import { getT } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
export default async function WaitlistForm({ areas, kind = "customer", cta }: { areas?: { slug: string; name: string; pincode?: string }[]; kind?: string; cta?: string }) {
  const { lang } = await getT(); const L = (a: Tri) => pick(lang, a);
  return (<form action={joinWaitlist} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="kind" value={kind} />
    <input name="name" placeholder={L(["Your name", "आपका नाम", "તમારું નામ"])} className="input" autoComplete="name" /><input name="phone" placeholder={L(["Mobile number", "मोबाइल नंबर", "મોબાઇલ નંબર"])} inputMode="tel" className="input" autoComplete="tel" />
    {areas && <select name="area" className="input sm:col-span-2" defaultValue=""><option value="">{L(["Your area in Ahmedabad", "अहमदाबाद में आपका इलाका", "અમદાવાદમાં તમારો વિસ્તાર"])}</option>{areas.map((a) => <option key={a.slug} value={a.slug}>{a.name}{a.pincode ? ` · ${a.pincode}` : ""}</option>)}</select>}
    <button className="btn btn-primary sm:col-span-2">{cta || L(["Notify me", "मुझे सूचित करें", "મને જણાવો"])}</button></form>);
}
