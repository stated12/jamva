import { getT, } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
import Link from "next/link";
import { listRestaurants, listAreas } from "@/lib/data";
import RestaurantCard from "@/components/RestaurantCard";
export const metadata = { title: "Artisans & handmade goods in Ahmedabad", description: "Buy handmade goods straight from Ahmedabad artisans. Zero commission, pickup or one honest delivery fee." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ area?: string; q?: string }> }) {
  const sp = await searchParams; const { t, lang } = await getT(); const L = (a: Tri) => pick(lang, a);
  const [areas, rs] = await Promise.all([listAreas().catch(() => []), listRestaurants({ area: sp.area, q: sp.q, limit: 60, kind: "artisan" }).catch(() => [])]);
  return (<div className="wrap py-10"><p className="kicker">{L(["Artisans", "कारीगर", "કારીગર"])}</p><h1 className="mt-1 text-4xl md:text-5xl">{L(["Handmade, straight from the maker", "हाथ से बना, सीधे कारीगर से", "હાથે બનાવેલું, સીધું કારીગર પાસેથી"])}</h1>
    <p className="mt-2 text-muted">{L(["Crafts, textiles, pottery, home-made goods. Maker prices, pick up from the artisan for free, or one honest delivery fee.", "हस्तशिल्प, कपड़े, मिट्टी के बर्तन, घर का बना सामान। कारीगर के दाम, खुद लेने पर मुफ़्त, या एक ईमानदार डिलीवरी फ़ीस।", "હસ્તકલા, કાપડ, માટીકામ, ઘરે બનાવેલી વસ્તુઓ. કારીગરના ભાવ, જાતે લેવા પર મફત, અથવા એક પ્રામાણિક ડિલિવરી ફી."])}</p>
    <form method="get" className="mt-6 flex flex-wrap gap-2"><input name="q" defaultValue={sp.q} placeholder={L(["Search artisans", "दुकान खोजें", "દુકાન શોધો"])} className="input !w-auto min-w-[12rem] flex-1" /><select name="area" defaultValue={sp.area || ""} className="input !w-auto min-w-[12rem]" aria-label="Area"><option value="">{t("rs_all_areas")} ({areas.length})</option>{areas.map((a: any) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select><button className="btn btn-dark">{t("search")}</button></form>
    {rs.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rs.map((r: any) => <RestaurantCard key={r.id} r={r} />)}</div> : (
      <div className="card mt-8 p-8 text-center"><h2 className="text-3xl">{L(["No artisans yet", "अभी कोई कारीगर नहीं", "હજી કોઈ કારીગર નથી"])}</h2><p className="mx-auto mt-2 max-w-md text-muted">{L(["The first artisans are joining soon. Make or sell handmade goods? List free.", "पहले कारीगर जल्द जुड़ रहे हैं। हस्तशिल्प बनाते या बेचते हैं? मुफ़्त जोड़ें।", "પહેલા કારીગર જલદી જોડાઈ રહ્યા છે. હસ્તકલા બનાવો કે વેચો છો? મફત જોડો."])}</p><p className="mt-5"><Link href="/partner/register" className="btn btn-primary">{L(["List your craft", "अपनी कला जोड़ें", "તમારી કળા ઉમેરો"])}</Link></p></div>)}</div>);
}
