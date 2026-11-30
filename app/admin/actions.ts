"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/session";
import { clean, todayIST, normPhone, isPhone } from "@/lib/format";
import { getListing, getVendorListing } from "@/lib/pricing";
import { notify } from "@/lib/notify";
import { refundOrder, setOrderStatus } from "@/lib/orders";
import { announceToDrivers } from "@/lib/drivers";
import { reconcilePayments } from "@/lib/payments";
/** Sends the admin back to the page they clicked from, with the database error (if any) shown in a banner. */
async function bounce(msg?: string): Promise<void> {
  let path = "/admin"; try { const ref = (await headers()).get("referer"); if (ref) { const u = new URL(ref); if (u.pathname.startsWith("/admin")) path = u.pathname; } } catch { /* ignore */ }
  redirect(msg ? `${path}?err=${encodeURIComponent(msg.slice(0, 300))}` : `${path}?ok=1`);
}
/** Admin button: ask Razorpay about recent unpaid payments and settle any that were really paid. */
export async function reconcileNow() { await requireAdmin(); await reconcilePayments(); revalidatePath("/admin/health"); }
export async function restaurantDecision(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 20), note = clean(fd.get("note"), 300) || null;
  const { data: r } = await db().from("restaurants").select("id,name,owner_id,trial_until,kind,licence_verified,pharmacist_verified").eq("id", id).maybeSingle(); if (!r) return bounce("Restaurant not found."); if (!act) return bounce("The button tap was not received. Refresh and try again.");
  if (act === "verify_licence" || act === "verify_pharmacist" || act === "unverify") {
    if (r.kind !== "pharmacy") return bounce("Only pharmacies have licence checks.");
    const patch = act === "unverify" ? { licence_verified: false, pharmacist_verified: false } : act === "verify_licence" ? { licence_verified: true } : { pharmacist_verified: true };
    const up = await db().from("restaurants").update(patch).eq("id", id); if (up.error) return bounce(up.error.message);
    console.log("[audit] pharmacy check", act, "restaurant", id, "by admin");
    revalidatePath("/admin/restaurants"); return bounce();
  }
  if (act === "approve") {
    if (r.kind === "pharmacy" && !(r.licence_verified && r.pharmacist_verified)) return bounce("A pharmacy cannot go live until both the drug licence and the registered pharmacist are verified.");
    const l = r.kind === "street_vendor" ? await getVendorListing() : await getListing(); const d = new Date(todayIST() + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + (l.trial_days || 90));
    const up = await db().from("restaurants").update({ status: "approved", approved_at: new Date().toISOString(), trial_until: r.trial_until || d.toISOString().slice(0, 10), admin_note: note }).eq("id", id).select("id,status").maybeSingle();
    if (up.error || up.data?.status !== "approved") { console.error("[admin] approve failed", up.error?.message); return bounce(up.error?.message || "The restaurant could not be approved (no row updated)."); }
    const chk = await db().from("restaurants").select("status").eq("id", id).maybeSingle();
    if (chk.data?.status !== "approved") return bounce(`Approval did not stick. Database says status is "${chk.data?.status ?? "unknown"}".`);
    await notify(r.owner_id, { title: [`${r.name} is approved`, `${r.name} को मंज़ूरी मिल गई`, `${r.name} ને મંજૂરી મળી ગઈ`], body: [`You have ${l.trial_days} days of free listing. Add your menu and tap Open to start receiving orders.`, `आपके पास ${l.trial_days} दिन की मुफ़्त लिस्टिंग है। मेन्यू जोड़ें और ऑर्डर पाने के लिए Open दबाएँ।`, `તમારી પાસે ${l.trial_days} દિવસની મફત લિસ્ટિંગ છે. મેનુ ઉમેરો અને ઓર્ડર મેળવવા Open દબાવો.`], href: "/partner/menu" });
  } else if (act === "open" || act === "close") {
    const up = await db().from("restaurants").update({ is_open: act === "open" }).eq("id", id).eq("status", "approved"); if (up.error) return bounce(up.error.message);
  } else if (act === "reject" || act === "suspend") {
    const up = await db().from("restaurants").update({ status: act === "reject" ? "rejected" : "suspended", is_open: false, admin_note: note }).eq("id", id); if (up.error) return bounce(up.error.message);
    await notify(r.owner_id, { title: act === "reject" ? [`${r.name}: application not approved`, `${r.name}: आवेदन मंज़ूर नहीं हुआ`, `${r.name}: અરજી મંજૂર થઈ નથી`] : [`${r.name} is suspended`, `${r.name} निलंबित है`, `${r.name} સસ્પેન્ડ છે`], body: note || ["Please contact Jamva support.", "कृपया Jamva सहायता से संपर्क करें।", "કૃપા કરીને Jamva સપોર્ટનો સંપર્ક કરો."], href: "/partner/dashboard" });
  }
  revalidatePath("/admin/restaurants"); revalidatePath("/admin/leads"); return bounce();
}
export async function adminOrderAction(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 20);
  if (act === "refund") await refundOrder(id);
  else if (["picked_up", "delivered", "cancelled"].includes(act)) await setOrderStatus(id, act, act === "cancelled" ? "Cancelled by Jamva support" : undefined, true);
  revalidatePath("/admin/orders");
}
export async function saveSettings(fd: FormData) {
  await requireAdmin();
  const tiers = [2, 4, 6, 8].map((km, i) => ({ upto_km: Number(fd.get("km" + i)) || km, fee: Math.max(0, Number(fd.get("fee" + i)) || 0) })).sort((a, b) => a.upto_km - b.upto_km);
  const fees = { tiers, max_km: tiers[tiers.length - 1].upto_km, gst_percent: Math.max(0, Number(fd.get("gst")) || 0), small_order_below: 0, cod_enabled: fd.get("cod") === "on", online_enabled: fd.get("online") === "on" };
  const listing = { yearly_fee: Math.max(0, Number(fd.get("yearly_fee")) || 0), gst_percent: Math.max(0, Number(fd.get("listing_gst")) || 0), trial_days: Math.max(0, Math.floor(Number(fd.get("trial_days")) || 0)) };
  const driver = { pay_percent: Math.min(100, Math.max(0, Number(fd.get("pay_percent")) || 0)), min_pay: Math.max(0, Number(fd.get("min_pay")) || 0), max_active: Math.min(5, Math.max(1, Math.floor(Number(fd.get("max_active")) || 2))), offer_nearest: Math.min(30, Math.max(1, Math.floor(Number(fd.get("offer_nearest")) || 5))), offer_radius_km: Math.min(50, Math.max(1, Number(fd.get("offer_radius_km")) || 8)) };
  const vendor = { monthly_fee: Math.max(0, Number(fd.get("v_monthly")) || 0), yearly_fee: Math.max(0, Number(fd.get("v_yearly")) || 0), gst_percent: Math.max(0, Number(fd.get("v_gst")) || 0), trial_days: Math.max(0, Math.floor(Number(fd.get("v_trial")) || 0)) };
  await db().from("settings").upsert([{ key: "fees", value: fees }, { key: "listing", value: listing }, { key: "driver", value: driver }, { key: "vendor_listing", value: vendor }], { onConflict: "key" }); revalidatePath("/admin/settings");
}
export async function driverDecision(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 20), note = clean(fd.get("note"), 300) || null;
  const { data: d } = await db().from("drivers").select("id,name,user_id").eq("id", id).maybeSingle(); if (!d) return;
  if (act === "approve") {
    const up = await db().from("drivers").update({ status: "active", approved_at: new Date().toISOString(), admin_note: note }).eq("id", id).select("id,status").maybeSingle();
    if (up.error || up.data?.status !== "active") { console.error("[admin] rider approve failed", up.error?.message); return bounce(up.error?.message || "The rider could not be approved (no row updated)."); }
    await notify(d.user_id, { title: ["You are approved as a Jamva rider", "आपको Jamva राइडर के रूप में मंज़ूरी मिल गई", "તમને Jamva રાઇડર તરીકે મંજૂરી મળી ગઈ"], body: ["Open the rider app, go online and take your first delivery.", "राइडर ऐप खोलें, ऑनलाइन हों और अपनी पहली डिलीवरी लें।", "રાઇડર એપ ખોલો, ઑનલાઇન થાઓ અને તમારી પહેલી ડિલિવરી લો."], href: "/driver" });
  } else if (act === "block") {
    const up = await db().from("drivers").update({ status: "blocked", is_online: false, admin_note: note }).eq("id", id); if (up.error) return bounce(up.error.message);
    await notify(d.user_id, { title: ["Your rider account is not active", "आपका राइडर खाता सक्रिय नहीं है", "તમારું રાઇડર ખાતું સક્રિય નથી"], body: note || ["Please contact Jamva support.", "कृपया Jamva सहायता से संपर्क करें।", "કૃપા કરીને Jamva સપોર્ટનો સંપર્ક કરો."], href: "/driver" });
  }
  revalidatePath("/admin/drivers"); revalidatePath("/admin/leads"); return bounce();
}
export async function driverLedgerEntry(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), kind = clean(fd.get("kind"), 20), amount = Math.round(Number(fd.get("amount")) * 100);
  if (!["payout", "cash_deposit"].includes(kind) || !(amount > 0) || amount > 100000000) return;
  const { data: d } = await db().from("drivers").select("id,user_id").eq("id", id).maybeSingle(); if (!d) return;
  await db().from("driver_ledger").insert({ driver_id: id, kind, amount_paise: amount, note: clean(fd.get("note"), 120) || null });
  await notify(d.user_id, { title: kind === "payout" ? ["Payout sent to you", "आपको भुगतान भेजा गया", "તમને ચુકવણી મોકલી"] : ["Cash deposit recorded", "नकद जमा दर्ज हुआ", "રોકડ જમા નોંધાઈ"], body: [`₹${(amount / 100).toLocaleString("en-IN")} recorded in your earnings.`, `₹${(amount / 100).toLocaleString("en-IN")} आपकी कमाई में दर्ज हुआ।`, `₹${(amount / 100).toLocaleString("en-IN")} તમારી કમાણીમાં નોંધાયા.`], href: "/driver/earnings" });
  revalidatePath("/admin/drivers");
}
export async function adminAssignDriver(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), driverId = clean(fd.get("driver_id"), 40);
  const { data: o } = await db().from("orders").select("id,code,status,customer_id,delivery_fee_paise,address,restaurants:jm_restaurants(name)").eq("id", id).maybeSingle();
  if (!o || !["accepted", "preparing", "ready", "picked_up"].includes(o.status)) return;
  if (!driverId) { await db().from("orders").update({ driver_id: null, driver_assigned_at: null }).eq("id", id); if (o.status !== "picked_up") await announceToDrivers(o); revalidatePath("/admin/orders"); return; }
  const { data: d } = await db().from("drivers").select("id,name,user_id,status").eq("id", driverId).maybeSingle(); if (!d || d.status !== "active") return;
  await db().from("orders").update({ driver_id: d.id, driver_assigned_at: new Date().toISOString() }).eq("id", id);
  await db().from("order_events").insert({ order_id: id, status: o.status, note: `Rider assigned by Jamva: ${d.name}` });
  await notify(d.user_id, { title: [`Delivery ${o.code} assigned to you`, `डिलीवरी ${o.code} आपको सौंपी गई`, `ડિલિવરી ${o.code} તમને સોંપાઈ`], body: [`Pick up from ${o.restaurants?.name || "the restaurant"}.`, `${o.restaurants?.name || "रेस्टोरेंट"} से उठाएँ।`, `${o.restaurants?.name || "રેસ્ટોરન્ટ"} પરથી લો.`], href: "/driver" });
  await notify(o.customer_id, { title: [`Order ${o.code}: ${d.name} will deliver it`, `ऑर्डर ${o.code}: ${d.name} डिलीवर करेंगे`, `ઓર્ડર ${o.code}: ${d.name} ડિલિવર કરશે`], body: ["You can call your rider from the order page.", "आप ऑर्डर पेज से अपने राइडर को कॉल कर सकते हैं।", "તમે ઓર્ડર પેજ પરથી તમારા રાઇડરને કૉલ કરી શકો છો."], href: `/order/${o.code}` });
  revalidatePath("/admin/orders");
}
export async function leadUpdate(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), st = clean(fd.get("status"), 12);
  await db().from("waitlist").update({ status: ["new", "contacted", "closed"].includes(st) ? st : "new", note: clean(fd.get("note"), 300) || null }).eq("id", id); revalidatePath("/admin/leads");
}
export async function setCityStatus(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), st = clean(fd.get("status"), 10) === "live" ? "live" : "waitlist";
  await db().from("cities").update({ status: st }).eq("id", id); revalidatePath("/admin/cities"); revalidatePath("/", "layout");
}
export async function addCity(fd: FormData) {
  await requireAdmin(); const name = clean(fd.get("name"), 60); if (name.length < 2) return;
  await db().from("cities").upsert({ slug: name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""), name, state: clean(fd.get("state"), 60) || null, status: "waitlist", sort_order: 200 }, { onConflict: "slug" }); revalidatePath("/admin/cities");
}

// ---- Merchant payouts (manual now; the same rows will be used when RazorpayX is activated) ----
const istDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
function back(msg: string, ok = false): never { redirect("/admin/payouts?" + (ok ? "ok=" : "err=") + encodeURIComponent(msg)); }
export async function verifyBank(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40);
  const { error } = await db().from("restaurants").update({ bank_verified: true }).eq("id", id); if (error) back(error.message);
  console.log("[audit] bank verified for restaurant", id); revalidatePath("/admin/payouts"); back("Bank details marked verified.", true);
}
export async function createPayout(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40);
  const { data: r } = await db().from("restaurants").select("id,name,owner_id,bank_verified,bank_account,upi_id").eq("id", id).maybeSingle(); if (!r) back("Store not found.");
  if (!r!.bank_verified || !(r!.bank_account || r!.upi_id)) back("Verify the bank or UPI details first.");
  const { merchantBalance } = await import("@/lib/payouts"); const b = await merchantBalance(id);
  if (b.payable < 100) back("Nothing payable yet (minimum ₹1).");
  const key = `${id}:${istDay()}`;
  const { error } = await db().from("merchant_ledger").insert({ restaurant_id: id, kind: "payout", amount_paise: b.payable, status: "pending", method: "manual", idempotency_key: key, note: "Daily settlement " + istDay() });
  if (error) back(error.code === "23505" ? "A settlement for this store was already created today." : error.message);
  console.log("[audit] payout created", key, b.payable); revalidatePath("/admin/payouts"); back(`Settlement of ₹${(b.payable / 100).toLocaleString("en-IN")} created. Send it, then mark it paid with the bank reference.`, true);
}
export async function settlePayout(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 10), utr = clean(fd.get("utr"), 40);
  const { data: p } = await db().from("merchant_ledger").select("id,restaurant_id,amount_paise,status,kind").eq("id", id).maybeSingle(); if (!p || p.kind !== "payout") back("Payout not found.");
  if (p!.status !== "pending") back("This payout is already " + p!.status + ".");
  if (act === "paid" && utr.length < 6) back("Enter the bank / UPI reference (UTR) of the transfer.");
  const { error } = await db().from("merchant_ledger").update(act === "paid" ? { status: "paid", utr, paid_at: new Date().toISOString() } : { status: "failed", note: clean(fd.get("note"), 120) || "Failed", idempotency_key: `failed:${id}` }).eq("id", id).eq("status", "pending"); if (error) back(error.message);
  const { data: r } = await db().from("restaurants").select("owner_id").eq("id", p!.restaurant_id).maybeSingle();
  if (r?.owner_id) await notify(r.owner_id, act === "paid" ? { title: ["Payout sent to you", "आपको भुगतान भेजा गया", "તમને ચુકવણી મોકલી"], body: [`₹${(p!.amount_paise / 100).toLocaleString("en-IN")} sent. Reference ${utr}.`, `₹${(p!.amount_paise / 100).toLocaleString("en-IN")} भेजा गया। रेफ़रेंस ${utr}।`, `₹${(p!.amount_paise / 100).toLocaleString("en-IN")} મોકલ્યા. રેફરન્સ ${utr}.`], href: "/partner/earnings" } : { title: ["Payout failed, we will retry", "भुगतान विफल, हम फिर कोशिश करेंगे", "ચુકવણી નિષ્ફળ, ફરી પ્રયાસ કરીશું"], body: ["Please check your bank details.", "कृपया अपने बैंक विवरण जाँचें।", "કૃપા કરીને તમારી બેંક વિગતો ચકાસો."], href: "/partner/earnings" });
  console.log("[audit] payout", act, id); revalidatePath("/admin/payouts"); back(act === "paid" ? "Marked paid." : "Marked failed. The amount is payable again.", true);
}
export async function addAdjustment(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), amt = Math.round(Number(fd.get("amount")) * 100), note = clean(fd.get("note"), 120);
  if (!id || !Number.isFinite(amt) || amt === 0 || Math.abs(amt) > 100000000 || note.length < 3) back("Enter a store, a non-zero amount and a reason.");
  const { error } = await db().from("merchant_ledger").insert({ restaurant_id: id, kind: "adjustment", amount_paise: amt, status: "paid", idempotency_key: "adj:" + crypto.randomUUID(), note }); if (error) back(error.message);
  console.log("[audit] adjustment", id, amt, note); revalidatePath("/admin/payouts"); back("Adjustment recorded.", true);
}

// ---- Rewards settings ----
const num = (v: FormDataEntryValue | null, lo: number, hi: number, d: number) => { const n = Math.floor(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };
export async function saveRewardSettings(fd: FormData) {
  await requireAdmin();
  const patch = { enabled: fd.get("enabled") === "on", points_per_100: num(fd.get("points_per_100"), 0, 100, 5), min_order_paise: num(fd.get("min_order"), 0, 100000, 100) * 100, point_value_paise: num(fd.get("point_value_paise"), 1, 100, 10), max_redeem_pct: num(fd.get("max_redeem_pct"), 0, 50, 20), expiry_days: num(fd.get("expiry_days"), 30, 1095, 365), first_order_bonus: num(fd.get("first_order_bonus"), 0, 1000, 50), referrer_bonus: num(fd.get("referrer_bonus"), 0, 1000, 100), referee_bonus: num(fd.get("referee_bonus"), 0, 1000, 50), max_referrals: num(fd.get("max_referrals"), 0, 200, 20), tier_regular: num(fd.get("tier_regular"), 1, 1e6, 500), tier_plus: num(fd.get("tier_plus"), 1, 1e6, 2000), tier_champion: num(fd.get("tier_champion"), 1, 1e6, 5000), updated_at: new Date().toISOString() };
  const { error } = await db().from("reward_settings").update(patch).eq("id", 1); if (error) redirect("/admin/rewards?err=" + encodeURIComponent(error.message));
  console.log("[audit] reward settings changed", JSON.stringify(patch)); revalidatePath("/admin/rewards"); redirect("/admin/rewards?ok=Saved.");
}
export async function adjustPoints(fd: FormData) {
  await requireAdmin(); const phone = normPhone(clean(fd.get("phone"), 20)), pts = Math.trunc(Number(fd.get("points"))), note = clean(fd.get("note"), 120);
  if (!isPhone(phone) || !Number.isFinite(pts) || pts === 0 || Math.abs(pts) > 10000 || note.length < 3) redirect("/admin/rewards?err=" + encodeURIComponent("Enter the customer phone, a non-zero point amount and a reason."));
  const { data: p } = await db().from("profiles").select("id").eq("phone", phone).limit(1).maybeSingle(); if (!p) redirect("/admin/rewards?err=" + encodeURIComponent("No customer with that phone number."));
  const { error } = await db().from("reward_ledger").insert({ user_id: p.id, kind: "adjust", points: pts, note, idempotency_key: "adj:" + crypto.randomUUID() }); if (error) redirect("/admin/rewards?err=" + encodeURIComponent(error.message));
  console.log("[audit] points adjusted", p.id, pts, note); revalidatePath("/admin/rewards"); redirect("/admin/rewards?ok=Adjustment recorded.");
}

// ---- Support tickets ----
export async function ticketUpdate(fd: FormData) {
  const admin = await requireAdmin(); const code = clean(fd.get("code"), 12), body = clean(fd.get("body"), 2000), internal = fd.get("internal") === "on";
  const status = clean(fd.get("status"), 20), priority = clean(fd.get("priority"), 10), assign = fd.get("assign") === "me";
  const { data: t } = await db().from("tickets").select("id,user_id,status,subject,created_at,assigned_to").eq("code", code).maybeSingle(); if (!t) redirect("/admin/support");
  const patch: Record<string, any> = { updated_at: new Date().toISOString() };
  if (["open", "assigned", "in_progress", "awaiting_response", "resolved", "closed"].includes(status)) { patch.status = status; patch.resolved_at = status === "resolved" || status === "closed" ? new Date().toISOString() : null; }
  if (["low", "normal", "high", "urgent"].includes(priority)) patch.priority = priority;
  if (assign) { patch.assigned_to = admin.id; if (!patch.status && t.status === "open") patch.status = "assigned"; }
  if (body.length >= 2) await db().from("ticket_messages").insert({ ticket_id: t.id, author_id: admin.id, author_role: "admin", body, internal });
  const { error } = await db().from("tickets").update(patch).eq("id", t.id); if (error) redirect("/admin/support/" + code + "?err=" + encodeURIComponent(error.message));
  const visibleReply = body.length >= 2 && !internal, statusChanged = patch.status && patch.status !== t.status;
  if (visibleReply || statusChanged) await notify(t.user_id, { title: [`Update on your support request ${code}`, `आपके सहायता अनुरोध ${code} पर अपडेट`, `તમારી સહાય વિનંતી ${code} પર અપડેટ`], body: visibleReply ? [body.slice(0, 140), body.slice(0, 140), body.slice(0, 140)] : [`Status: ${patch.status.replace("_", " ")}`, `स्थिति: ${patch.status.replace("_", " ")}`, `સ્થિતિ: ${patch.status.replace("_", " ")}`], href: "/support/" + code });
  console.log("[audit] ticket", code, JSON.stringify({ status: patch.status, priority: patch.priority, internal, replied: body.length >= 2 }));
  revalidatePath("/admin/support"); redirect("/admin/support/" + code + "?ok=Updated.");
}

export async function releaseCod(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40);
  const { data: os } = await db().from("orders").select("id,address").eq("restaurant_id", id).eq("status", "delivered").eq("payment_method", "cod").is("cod_released_at", null).limit(2000);
  const ids = (os || []).filter((o: any) => !o.address?.pickup).map((o: any) => o.id); if (!ids.length) back("No cash orders waiting for this store.");
  const { error } = await db().from("orders").update({ cod_released_at: new Date().toISOString() }).in("id", ids).is("cod_released_at", null); if (error) back(error.message);
  console.log("[audit] cod released", id, ids.length, "orders"); revalidatePath("/admin/payouts"); back(`${ids.length} cash order(s) released. They are now payable to the store.`, true);
}

/** Admin: set the same weekly opening hours for a store (all 7 days) and switch the schedule on. */
export async function adminSetHours(fd: FormData) {
  await requireAdmin(); const id = clean(fd.get("id"), 40), o = clean(fd.get("o"), 5), c = clean(fd.get("c"), 5);
  if (!/^\d{2}:\d{2}$/.test(o) || !/^\d{2}:\d{2}$/.test(c)) return bounce("Enter opening and closing times.");
  const hours: Record<string, any> = {}; for (const d of ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]) hours[d] = { o, c };
  const { error } = await db().from("restaurants").update({ hours, auto_hours: true }).eq("id", id);
  if (error) return bounce(error.message);
  revalidatePath("/admin/restaurants"); revalidatePath("/street-vendors"); revalidatePath("/"); return bounce();
}
