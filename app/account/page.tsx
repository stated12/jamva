import { requireUser } from "@/lib/session";
import PushButton from "@/components/PushButton";
import { logout } from "../actions";
import { getT } from "@/lib/i18n";
import { pick, type Tri } from "@/lib/pick";
export const metadata = { title: "Account" };
export default async function Page() {
  const p = await requireUser("/account"); const { lang } = await getT(); const L = (a: Tri) => pick(lang, a);
  return (<div className="wrap max-w-lg py-10"><h1 className="text-4xl">{L(["Account", "खाता", "ખાતું"])}</h1><div className="card mt-6 space-y-2 p-5"><p><b>{L(["Name", "नाम", "નામ"])}:</b> {p.full_name || "—"}</p><p><b>{L(["Email", "ईमेल", "ઇમેઇલ"])}:</b> {p.email}</p><p><b>{L(["Mobile", "मोबाइल", "મોબાઇલ"])}:</b> {p.phone || "—"}</p></div>
    <div className="card mt-4 p-5"><p className="font-bold">{L(["Phone alerts", "फ़ोन अलर्ट", "ફોન એલર્ટ"])}</p><p className="mb-3 text-sm text-muted">{L(["Get order updates even when Jamva is closed.", "Jamva बंद होने पर भी ऑर्डर अपडेट पाएँ।", "Jamva બંધ હોય ત્યારે પણ ઓર્ડર અપડેટ મેળવો."])}</p><PushButton /></div>
    <form action={logout} className="mt-6"><button className="btn btn-line">{L(["Sign out", "साइन आउट", "સાઇન આઉટ"])}</button></form></div>);
}
