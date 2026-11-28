import Link from "next/link";
import { getT } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
export const metadata = { title: "Thank you", robots: { index: false } };
export default async function Page({ searchParams }: { searchParams: Promise<{ city?: string; role?: string; live?: string }> }) {
  const sp = await searchParams; const { lang } = await getT(); const L = (a: Tri) => pick(lang, a); const city = (sp.city || "your city").slice(0, 60);
  return (<div className="wrap max-w-xl py-16 text-center"><h1 className="text-4xl">{L(["Thanks for registering!", "रजिस्टर करने के लिए धन्यवाद!", "નોંધણી કરવા બદલ આભાર!"])}</h1>
    <p className="mt-4 rounded-2xl bg-leaf-soft p-4 font-semibold text-leaf">{sp.live === "1" ? L([`You are on our launch list for ${city}. Our team will call you with the next steps.`, `आप ${city} की हमारी लॉन्च सूची में हैं। हमारी टीम अगले कदम बताने के लिए आपको कॉल करेगी।`, `તમે ${city} માટેની અમારી લૉન્ચ યાદીમાં છો. અમારી ટીમ આગળના પગલાં માટે તમને કૉલ કરશે.`]) : L([`You're on our priority waitlist for ${city}. We're starting in Ahmedabad and will notify you as soon as we launch in your city.`, `आप ${city} की हमारी प्राथमिकता प्रतीक्षा सूची में हैं। हम अहमदाबाद से शुरू कर रहे हैं और आपके शहर में लॉन्च होते ही बताएँगे।`, `તમે ${city} માટેની અમારી પ્રાથમિકતા વેઇટલિસ્ટમાં છો. અમે અમદાવાદથી શરૂ કરી રહ્યા છીએ અને તમારા શહેરમાં લૉન્ચ થતાં જ જણાવીશું.`])}</p>
    <p className="mt-4 text-sm text-muted">{L(["Questions? Write to support@jamva.in.", "सवाल हैं? support@jamva.in पर लिखें।", "પ્રશ્નો છે? support@jamva.in પર લખો."])}</p><Link href="/" className="btn btn-dark mt-6">{L(["Back to Jamva", "Jamva पर वापस जाएँ", "Jamva પર પાછા જાઓ"])}</Link></div>);
}
