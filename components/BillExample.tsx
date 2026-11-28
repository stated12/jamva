import { rupees } from "@/lib/format";
import { Tr } from "./Lang";
import type { Tri } from "@/lib/pick";
/** The honest bill. Numbers are an example; real prices are computed server-side at checkout. */
export default function BillExample({ fee = 3500, gstPct = 18 }: { fee?: number; gstPct?: number }) {
  const food = 30000, gst = Math.round((fee * gstPct) / 100), total = food + fee + gst;
  const rows: [Tri, string, boolean?][] = [
    [["Food (same price as the restaurant menu)", "खाना (रेस्टोरेंट के मेन्यू जितनी ही कीमत)", "ખોરાક (રેસ્ટોરન્ટના મેનુ જેટલી જ કિંમત)"], rupees(food)],
    [["Platform fee", "प्लेटफ़ॉर्म फ़ीस", "પ્લેટફોર્મ ફી"], "₹0", true], [["Packaging charge", "पैकेजिंग चार्ज", "પેકેજિંગ ચાર્જ"], "₹0", true], [["Handling charge", "हैंडलिंग चार्ज", "હેન્ડલિંગ ચાર્જ"], "₹0", true],
    [["Delivery fee (about 3 km)", "डिलीवरी फ़ीस (लगभग 3 किमी)", "ડિલિવરી ફી (લગભગ 3 કિમી)"], rupees(fee)], [[`GST on delivery (${gstPct}%)`, `डिलीवरी पर GST (${gstPct}%)`, `ડિલિવરી પર GST (${gstPct}%)`], rupees(gst)]];
  return (<div className="card p-5"><p className="kicker"><Tr t={["An example bill", "एक उदाहरण बिल", "એક ઉદાહરણ બિલ"]} /></p><ul className="mt-3 divide-y divide-line text-sm">{rows.map(([a, b, z]) => (<li key={a[0]} className="flex justify-between py-2"><span><Tr t={a} /></span><span className={z ? "font-bold text-leaf" : "font-semibold"}>{b}</span></li>))}<li className="flex justify-between py-3 text-base font-extrabold"><span><Tr t={["You pay", "आप देते हैं", "તમે ચૂકવો છો"]} /></span><span>{rupees(total)}</span></li></ul><p className="text-xs text-muted"><Tr t={["Example for a ₹300 order. Delivery fee depends on distance and is always shown before you pay.", "₹300 के ऑर्डर का उदाहरण। डिलीवरी फ़ीस दूरी पर निर्भर करती है और भुगतान से पहले हमेशा दिखाई जाती है।", "₹300ના ઓર્ડરનું ઉદાહરણ. ડિલિવરી ફી અંતર પર આધારિત છે અને ચુકવણી પહેલાં હંમેશા બતાવવામાં આવે છે."]} /></p></div>);
}
