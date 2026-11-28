import type { T } from "@/lib/i18n";
/** Friendly note shown wherever a listing fee is mentioned: free days stay free, paying early is welcome, the paid period starts after the free period. */
export default function AdvanceNote({ t, days, dark = false, className = "" }: { t: T; days: number; dark?: boolean; className?: string }) {
  return (<div className={`rounded-2xl border p-4 text-sm ${dark ? "border-white/20 bg-white/10 text-white/90" : "border-kesar/40 bg-[#FFF6E5] text-[#4a3d33]"} ${className}`}><p className="font-extrabold">🌱 {t("adv_title", { days })}</p><p className="mt-1">{t("adv_body", { days })}</p></div>);
}
