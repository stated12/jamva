import { getT, } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
import Link from "next/link";
import { listRestaurants, listAreas } from "@/lib/data";
import RestaurantCard from "@/components/RestaurantCard";
export const metadata = { title: "Medical stores & pharmacies in Ahmedabad", description: "Health and wellness products from licensed pharmacies in Ahmedabad." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ area?: string; q?: string }> }) {
  const sp = await searchParams; const { t, lang } = await getT(); const L = (a: Tri) => pick(lang, a);
  const [areas, rs] = await Promise.all([listAreas().catch(() => []), listRestaurants({ area: sp.area, q: sp.q, limit: 60, kind: "pharmacy" }).catch(() => [])]);
  return (<div className="wrap py-10"><p className="kicker">{L(["Medical", "मेडिकल", "મેડિકલ"])}</p><h1 className="mt-1 text-4xl md:text-5xl">{L(["Licensed pharmacies near you", "आपके पास लाइसेंस प्राप्त फ़ार्मेसी", "તમારી નજીક લાઇસન્સવાળી ફાર્મસી"])}</h1>
    <p className="mt-2 text-muted">{L(["Over-the-counter and wellness products from pharmacies whose drug licence and pharmacist we have verified. Prescription medicines cannot be ordered online yet. For emergencies call 108.", "लाइसेंस और फ़ार्मासिस्ट सत्यापित फ़ार्मेसी से बिना-पर्ची और वेलनेस उत्पाद। प्रिस्क्रिप्शन वाली दवाइयाँ अभी ऑनलाइन ऑर्डर नहीं हो सकतीं। आपातकाल में 108 पर कॉल करें।", "લાઇસન્સ અને ફાર્માસિસ્ટ ચકાસેલી ફાર્મસીથી ઓવર-ધ-કાઉન્ટર અને વેલનેસ ઉત્પાદનો. પ્રિસ્ક્રિપ્શનવાળી દવાઓ હજી ઑનલાઇન ઓર્ડર થઈ શકતી નથી. કટોકટીમાં 108 પર કૉલ કરો."])}</p>
    <form method="get" className="mt-6 flex flex-wrap gap-2"><input name="q" defaultValue={sp.q} placeholder={L(["Search pharmacies", "फ़ार्मेसी खोजें", "ફાર્મસી શોધો"])} className="input !w-auto min-w-[12rem] flex-1" /><select name="area" defaultValue={sp.area || ""} className="input !w-auto min-w-[12rem]" aria-label="Area"><option value="">{t("rs_all_areas")} ({areas.length})</option>{areas.map((a: any) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select><button className="btn btn-dark">{t("search")}</button></form>
    {rs.length ? <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{rs.map((r: any) => <RestaurantCard key={r.id} r={r} />)}</div> : (
      <div className="card mt-8 p-8 text-center"><h2 className="text-3xl">{L(["No pharmacies yet", "अभी कोई फ़ार्मेसी नहीं", "હજી કોઈ ફાર્મસી નથી"])}</h2><p className="mx-auto mt-2 max-w-md text-muted">{L(["Pharmacies are joining after licence checks. Licensed pharmacy? Apply to join.", "फ़ार्मेसी लाइसेंस जाँच के बाद जुड़ रही हैं। लाइसेंस प्राप्त फ़ार्मेसी? जुड़ने के लिए आवेदन करें।", "ફાર્મસી લાઇસન્સ ચકાસણી પછી જોડાઈ રહી છે. લાઇસન્સવાળી ફાર્મસી? જોડાવા અરજી કરો."])}</p><p className="mt-5"><Link href="/pharmacy/join" className="btn btn-primary">{L(["Apply as a pharmacy", "फ़ार्मेसी के रूप में आवेदन", "ફાર્મસી તરીકે અરજી"])}</Link></p></div>)}</div>);
}
