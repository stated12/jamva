import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { db } from "@/lib/db";
export const metadata = { title: "Admin", robots: { index: false } };
export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  let pend: Record<string, number> = {}; try { const { data } = await db().from("restaurants").select("kind").eq("status", "pending").limit(500); (data || []).forEach((x: any) => { pend[x.kind || "restaurant"] = (pend[x.kind || "restaurant"] || 0) + 1; }); } catch { /* ignore */ }
  const n = (...k: string[]) => { const c = k.reduce((a, x) => a + (pend[x] || 0), 0); return c ? ` (${c} new)` : ""; };
  return (<div className="wrap py-8"><div className="flex flex-wrap items-center gap-2 border-b border-line pb-4"><b className="mr-3 font-display text-2xl">Admin</b>{[["/admin", "Overview"], ["/admin/leads", "Registrations"], ["/admin/restaurants", "All stores"], ["/admin/restaurants?kind=food", "Restaurants" + n("restaurant", "cloud_kitchen", "cafe_bakery")], ["/admin/restaurants?kind=street_vendor", "Street vendors" + n("street_vendor")], ["/admin/restaurants?kind=kirana", "Grocery" + n("kirana")], ["/admin/restaurants?kind=pharmacy", "Medical" + n("pharmacy")], ["/admin/restaurants?kind=artisan", "Artisans" + n("artisan")], ["/admin/restaurants?kind=street_goods", "Street goods" + n("street_goods")], ["/admin/cities", "Cities"], ["/admin/inbox", "Inbox"], ["/admin/health", "System check"], ["/admin/drivers", "Riders"], ["/admin/orders", "Orders"], ["/admin/payouts", "Store payouts"], ["/admin/rewards", "Rewards"], ["/admin/support", "Support"], ["/admin/donations", "Rider fund"], ["/admin/settings", "Fees & settings"]].map(([h, l]) => <Link key={h} href={h} className="chip !px-4 !py-2 text-sm hover:bg-kesar hover:text-white">{l}</Link>)}</div><div className="pt-6">{children}</div></div>);
}
