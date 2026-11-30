import Link from "next/link";
import Art from "./Art";
import { Tr } from "./Lang";
export default function RestaurantCard({ r }: { r: any }) {
  return (<Link href={`/r/${r.slug}`} className="group card block overflow-hidden transition hover:-translate-y-1 hover:shadow-xl">
    <div className="relative aspect-[16/10] overflow-hidden bg-soft">{r.cover_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={r.cover_url} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" /> : <Art seed={r.slug} kind="cover" className="h-full w-full" />}
      <span className={`absolute left-3 top-3 chip ${r.is_open ? "bg-leaf text-white" : "bg-white text-muted"}`}>{r.is_open ? <Tr t={["Open now", "अभी खुला", "હમણાં ખુલ્લું"]} /> : <Tr t={["Closed", "बंद", "બંધ"]} />}</span>{r.veg_only && <span className="absolute right-3 top-3 chip bg-white text-leaf"><Tr t={["Pure veg", "शुद्ध शाकाहारी", "શુદ્ધ શાકાહારી"]} /></span>}</div>
    <div className="p-4"><h3 className="text-xl group-hover:text-chilli">{r.name}</h3><p className="mt-1 line-clamp-1 text-sm text-muted">{(r.cuisines || []).join(" · ") || r.tagline}</p>
      <p className="mt-3 text-xs font-bold text-muted">{r.kind === "street_goods" ? <><Tr t={["Street goods", "स्ट्रीट गुड्स", "સ્ટ્રીટ ગુડ્સ"]} /> · {r.areas?.name}</> : r.kind === "artisan" ? <><Tr t={["Artisan", "कारीगर", "કારીગર"]} /> · {r.areas?.name}</> : r.kind === "pharmacy" ? <><Tr t={["Pharmacy", "फ़ार्मेसी", "ફાર્મસી"]} /> · {r.areas?.name}</> : r.kind === "kirana" ? <><Tr t={["Grocery store", "किराना स्टोर", "કિરાણા સ્ટોર"]} /> · {r.areas?.name}</> : r.kind === "street_vendor" ? <><Tr t={["Street vendor", "स्ट्रीट वेंडर", "સ્ટ્રીટ વેન્ડર"]} /> · {r.landmark || r.areas?.name}</> : r.areas?.name} · {r.prep_minutes}+ <Tr t={["min", "मिनट", "મિનિટ"]} />{r.min_order_paise ? <> · <Tr t={["Min", "न्यूनतम", "ઓછામાં ઓછા"]} /> ₹{r.min_order_paise / 100}</> : ""}</p></div></Link>);
}
