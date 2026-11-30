import Link from "next/link";
import { registerPharmacy } from "@/app/partner/actions";
import { listAreas, listCities, resolveCity } from "@/lib/data";
import CityPicker from "@/components/CityPicker";
import { getT } from "@/lib/i18n";
import { currentUser } from "@/lib/supabase-server";
export const metadata = { title: "Apply as a pharmacy" };
export const dynamic = "force-dynamic";
const MSG: Record<string, string> = {
  invalid: "Please check all required fields (licence, pharmacist details, declaration). Password needs 8+ characters.",
  doc: "Please upload your drug licence (PDF, JPG or PNG, up to 3 MB).",
  rate: "Too many attempts. Please try again in an hour.",
  exists: "This email already has an account. Sign in first, then come back.",
  save: "Could not save your application. Please try again.",
};
export default async function Page({ searchParams }: { searchParams: Promise<{ e?: string; city?: string }> }) {
  const sp = await searchParams; const { t } = await getT();
  const [areas, user, cities, geo] = await Promise.all([listAreas(), currentUser(), listCities(), resolveCity(sp.city)]);
  return (<div className="wrap max-w-2xl py-12"><p className="kicker">Pharmacy application</p><h1 className="text-4xl">Join Jamva as a licensed pharmacy</h1>
    <p className="mt-2 text-muted">Zero commission. We verify your drug licence and registered pharmacist before your store is visible. Your documents are stored privately and only seen by Jamva admins.</p>
    {sp.e && <p className="mt-4 rounded-xl bg-soft p-3 text-sm font-semibold text-chilli">{MSG[sp.e] || MSG.invalid} {sp.e === "exists" && <Link href="/login?next=/pharmacy/join" className="underline">Sign in</Link>}</p>}
    <div className="mt-6"><CityPicker action="/pharmacy/join" current={geo.name} cities={cities} t={t} /></div>
    {!geo.live ? <p className="card mt-6 p-5 text-sm font-semibold">Jamva is not live in {geo.name} yet.</p> :
    <form action={registerPharmacy} encType="multipart/form-data" className="mt-6 space-y-6"><input type="hidden" name="city" value={geo.name} />
      {!user ? <section className="card p-5"><h2 className="text-2xl">Your login</h2><div className="mt-4 grid gap-3 sm:grid-cols-2"><div><label className="label">Owner name *</label><input name="owner_name" required className="input" /></div><div><label className="label">Email *</label><input name="email" type="email" required className="input" autoComplete="email" /></div><div className="sm:col-span-2"><label className="label">Password (8+ characters) *</label><input name="password" type="password" minLength={8} required className="input" autoComplete="new-password" /></div></div></section>
        : <p className="card p-4 text-sm font-semibold">Signed in as {user.email}. This pharmacy will be linked to your account.</p>}
      <section className="card p-5"><h2 className="text-2xl">Pharmacy</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label">Pharmacy name *</label><input name="name" required className="input" /></div>
        <div><label className="label">Phone *</label><input name="phone" required inputMode="tel" className="input" /></div>
        <div><label className="label">Area *</label><select name="area" required className="input"><option value="">Select</option>{areas.map((a: any) => <option key={a.slug} value={a.slug}>{a.name}</option>)}</select></div>
        <div className="sm:col-span-2"><label className="label">Full address *</label><input name="address" required minLength={8} className="input" /></div>
        <div className="sm:col-span-2"><label className="label">Logo (optional)</label><input name="logo" type="file" accept="image/jpeg,image/png,image/webp" className="input" /></div></div></section>
      <section className="card p-5"><h2 className="text-2xl">Licence and pharmacist</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div><label className="label">Drug licence number *</label><input name="drug_licence_no" required className="input" /></div>
        <div><label className="label">Drug licence copy * (PDF/JPG/PNG)</label><input name="licence_doc" type="file" required accept="application/pdf,image/jpeg,image/png,image/webp" className="input" /></div>
        <div><label className="label">Registered pharmacist name *</label><input name="pharmacist_name" required className="input" /></div>
        <div><label className="label">Pharmacist registration no. *</label><input name="pharmacist_reg_no" required className="input" /></div>
        <div><label className="label">State Pharmacy Council *</label><input name="pharmacist_council" required className="input" placeholder="e.g. Gujarat State Pharmacy Council" /></div>
        <div><label className="label">Pharmacist certificate (optional)</label><input name="pharmacist_doc" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="input" /></div></div></section>
      <section className="card p-5"><label className="flex items-start gap-2 text-sm font-semibold"><input type="checkbox" name="declare" required className="mt-1 h-4 w-4" /> I declare that the details and documents above are genuine, and that my pharmacy is solely responsible for lawful dispensing. I understand Jamva is a technology platform, does not dispense medicines, and that prescription-only medicines cannot be sold through Jamva until a prescription-verification stage is launched.</label></section>
      <button className="btn btn-primary">Submit for verification</button></form>}</div>);
}
