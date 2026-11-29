import { getT, } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
import Link from "next/link";
import { listRestaurants, listAreas } from "@/lib/data";
import RestaurantCard from "@/components/RestaurantCard";
export const metadata = { title: "Grocery & Kirana stores in Ahmedabad", description: "Order groceries and daily essentials from neighbourhood kirana stores in Ahmedabad. Store prices, one honest delivery fee." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ area?: string; q?: string }> }) {
  const sp = await searchParams; const { t, lang } = await getT(); const L = (a: Tri) => pick(lang, a);
  const [areas, rs] = await Promise.all([listAreas().catch(() => []), listRestaurants({ area: sp.area, q: sp.q, limit: 60, kind: "kirana" }).catch(() => [])]);
  return (<div className="wrap py-10"><p className="kicker">{L(["Grocery & Kirana", "ग्रॉसरी और किराना", "ગ્રોસરી અને કિરાણા"])}</p><h1 className="mt-1 text-4xl md:text-5xl">{L(["Groceries from your neighbourhood store", "आपके मोहल्ले की दुकान से किराना", "તમારા મહોલ્લાની દુકાનથી કિરાણું"])}</h1>
    <p className="mt-2 text-muted">{L(["Staples, dairy, snacks and household essentials. Store prices, one honest delivery fee, or pick up yourself for free.", "राशन, डेयरी, स्नैक्स और घरेलू सामान। दुकान के दाम, एक ईमानदार डिलीवरी फ़ीस, या खुद लेने पर मुफ़्त।", "રાશન, ડેરી, નાસ્તા અને ઘરવપરાશની વસ્તુઓ. દુકાનના ભાવ, એક પ્રામાણિક ડિલિવરી ફી, અથવા જાતે લેવા પર મફત."])}</p>
    <form method="get" className="mt-6 flex flex-wrap gap-2"><input name="q" defaultValue={sp.q} placeholder={L(["Search stores", "दुकान खोजें", "દુકાન શોધો"])} className="input !w-auto min-w-[12rem] flex-1" /><select name="area" defaultValue={sp.area || ""} className="input !w-auto min-w-[12rem]" aria-label="Area"><option value="">{t("rs_all_areas")} ({areas.length})</option>{areas.map((a: any) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select><button className="btn btn-dark">{t("search")}</button></form>
    {rs.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rs.map((r: any) => <RestaurantCard key={r.id} r={r} />)}</div> : (
      <div className="card mt-8 p-8 text-center"><h2 className="text-3xl">{L(["No grocery stores yet", "अभी कोई किराना स्टोर नहीं", "હજી કોઈ કિરાણા સ્ટોર નથી"])}</h2><p className="mx-auto mt-2 max-w-md text-muted">{L(["The first kirana stores are joining soon. Own a store? List it free.", "पहले किराना स्टोर जल्द जुड़ रहे हैं। दुकान है? मुफ़्त जोड़ें।", "પહેલા કિરાણા સ્ટોર જલદી જોડાઈ રહ્યા છે. દુકાન છે? મફત જોડો."])}</p><p className="mt-5"><Link href="/partner/register" className="btn btn-primary">{L(["List your store", "अपनी दुकान जोड़ें", "તમારી દુકાન ઉમેરો"])}</Link></p></div>)}</div>);
}
