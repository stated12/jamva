import { getT, } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
import Link from "next/link";
import { listRestaurants, listAreas } from "@/lib/data";
import RestaurantCard from "@/components/RestaurantCard";
export const metadata = { title: "Street goods in Ahmedabad", description: "Utensils, clothing, toys and everyday goods from street sellers in Ahmedabad. Zero commission." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ area?: string; q?: string }> }) {
  const sp = await searchParams; const { t, lang } = await getT(); const L = (a: Tri) => pick(lang, a);
  const [areas, rs] = await Promise.all([listAreas().catch(() => []), listRestaurants({ area: sp.area, q: sp.q, limit: 60, kind: "street_goods" }).catch(() => [])]);
  return (<div className="wrap py-10"><p className="kicker">{L(["Street Goods", "स्ट्रीट गुड्स", "સ્ટ્રીટ ગુડ્સ"])}</p><h1 className="mt-1 text-4xl md:text-5xl">{L(["Everyday goods from street sellers", "सड़क किनारे विक्रेताओं से रोज़मर्रा का सामान", "શેરીના વેપારીઓ પાસેથી રોજિંદી વસ્તુઓ"])}</h1>
    <p className="mt-2 text-muted">{L(["Utensils, clothing, toys, accessories and household products. Seller prices, free pickup, or one honest delivery fee.", "बर्तन, कपड़े, खिलौने, एक्सेसरीज़ और घरेलू सामान। विक्रेता के दाम, खुद लेने पर मुफ़्त, या एक ईमानदार डिलीवरी फ़ीस।", "વાસણો, કપડાં, રમકડાં, એસેસરીઝ અને ઘરવપરાશની વસ્તુઓ. વેપારીના ભાવ, જાતે લેવા પર મફત, અથવા એક પ્રામાણિક ડિલિવરી ફી."])}</p>
    <form method="get" className="mt-6 flex flex-wrap gap-2"><input name="q" defaultValue={sp.q} placeholder={L(["Search sellers", "दुकान खोजें", "દુકાન શોધો"])} className="input !w-auto min-w-[12rem] flex-1" /><select name="area" defaultValue={sp.area || ""} className="input !w-auto min-w-[12rem]" aria-label="Area"><option value="">{t("rs_all_areas")} ({areas.length})</option>{areas.map((a: any) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select><button className="btn btn-dark">{t("search")}</button></form>
    {rs.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rs.map((r: any) => <RestaurantCard key={r.id} r={r} />)}</div> : (
      <div className="card mt-8 p-8 text-center"><h2 className="text-3xl">{L(["No street goods sellers yet", "अभी कोई विक्रेता नहीं", "હજી કોઈ વેપારી નથી"])}</h2><p className="mx-auto mt-2 max-w-md text-muted">{L(["The first sellers are joining soon. Sell goods on the street? List free.", "पहले विक्रेता जल्द जुड़ रहे हैं। सामान बेचते हैं? मुफ़्त जोड़ें।", "પહેલા વેપારી જલદી જોડાઈ રહ્યા છે. વસ્તુઓ વેચો છો? મફત જોડો."])}</p><p className="mt-5"><Link href="/partner/register" className="btn btn-primary">{L(["List your shop", "अपनी दुकान जोड़ें", "તમારી દુકાન ઉમેરો"])}</Link></p></div>)}</div>);
}
