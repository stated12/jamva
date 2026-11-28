import DonateForm from "@/components/DonateForm";
import { getT } from "@/lib/i18n";
export const metadata = { title: "Rider Care Fund", description: "Help Jamva delivery partners with medical emergencies, safety gear and support in difficult times." };
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: Promise<{ thanks?: string }> }) {
  const sp = await searchParams; const { t } = await getT();
  return (<div className="wrap max-w-xl py-12"><p className="kicker">❤️ {t("dn_nav")}</p><h1 className="text-4xl">{t("dn_title")}</h1><p className="mt-3 text-[#4a3d33]">{t("dn_lead")}</p>
    {sp.thanks && <p className="mt-5 rounded-xl bg-leaf-soft p-4 font-bold text-leaf">{t("dn_thanks")}</p>}
    <DonateForm labels={{ amount: t("dn_amount"), other: t("dn_other"), name: t("dn_name"), note: t("dn_note"), pay: t("dn_pay"), unavail: t("dn_unavail"), fail: t("dn_fail"), range: t("dn_range") }} />
    <p className="mt-4 text-xs text-muted">{t("dn_fine")}</p></div>);
}
