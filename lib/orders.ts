import { db } from "./db";
import { notify, whatsappOrder } from "./notify";
import { rupees } from "./format";
import { announceToDrivers, getDriverCfg, riderPay } from "./drivers";
/** Marks an online order as paid and tells the restaurant. Idempotent: running it twice does nothing the second time. */
export async function markOrderPaid(orderId: string, paymentId: string) {
  const { data: o } = await db().from("orders").select("*, restaurants:jm_restaurants(owner_id,name,whatsapp,phone)").eq("id", orderId).maybeSingle();
  if (o && o.status === "cancelled" && o.cancel_reason === "Payment not completed" && o.payment_method === "online") { // paid after the 30-minute window closed the order: give the money back
    await db().from("orders").update({ payment_status: "paid", razorpay_payment_id: paymentId }).eq("id", orderId); await refundOrder(orderId); return;
  }
  if (!o || o.status !== "pending_payment") return;
  const { data: moved, error } = await db().from("orders").update({ status: "placed", payment_status: "paid", razorpay_payment_id: paymentId, placed_at: new Date().toISOString() }).eq("id", orderId).eq("status", "pending_payment").select("id");
  if (error) throw new Error("order update failed: " + error.message); // makes the webhook fail so Razorpay retries it
  if (!moved?.length) return; // someone else already did this step
  await db().from("order_events").insert({ order_id: orderId, status: "placed", note: "Paid online" });
  await announceNewOrder(o);
}
export async function announceNewOrder(o: any) {
  const r = o.restaurants;
  await notify(r?.owner_id, { title: [`New order ${o.code}`, `नया ऑर्डर ${o.code}`, `નવો ઓર્ડર ${o.code}`], body: o.payment_method === "cod" ? [`${rupees(o.total_paise)} · Cash on delivery. Please accept it.`, `${rupees(o.total_paise)} · कैश ऑन डिलीवरी। कृपया स्वीकार करें।`, `${rupees(o.total_paise)} · કેશ ઓન ડિલિવરી. કૃપા કરીને સ્વીકારો.`] : [`${rupees(o.total_paise)} · Paid online. Please accept it.`, `${rupees(o.total_paise)} · ऑनलाइन भुगतान हो चुका। कृपया स्वीकार करें।`, `${rupees(o.total_paise)} · ઑનલાઇન ચુકવણી થઈ ગઈ. કૃપા કરીને સ્વીકારો.`], href: "/partner/dashboard" });
  await whatsappOrder(r?.whatsapp || r?.phone, o.code, o.total_paise);
  await notify(o.customer_id, { title: [`Order ${o.code} placed`, `ऑर्डर ${o.code} दे दिया गया`, `ઓર્ડર ${o.code} આપ્યો`], body: [`${r?.name || "The restaurant"} will confirm shortly.`, `${r?.name || "रेस्टोरेंट"} जल्द ही पुष्टि करेगा।`, `${r?.name || "રેસ્ટોરન્ટ"} જલદી પુષ્ટિ કરશે.`], href: `/order/${o.code}` });
}
export const NEXT_STATUS: Record<string, string> = { placed: "accepted", accepted: "preparing", preparing: "ready" };
import { refundRzpPayment } from "./razorpay";
/** Refunds a paid online order in full via Razorpay. If that fails the order is flagged refund_due so an admin can retry. */
export async function refundOrder(orderId: string) {
  const { data: o } = await db().from("orders").select("id,payment_method,payment_status,razorpay_payment_id,total_paise,code").eq("id", orderId).maybeSingle();
  if (!o || o.payment_method !== "online" || !["paid", "refund_due"].includes(o.payment_status) || !o.razorpay_payment_id) return; // refund_due can be retried
  try {
    const rf = await refundRzpPayment(o.razorpay_payment_id, o.total_paise / 100, { order: o.code });
    await db().from("orders").update({ payment_status: "refunded" }).eq("id", orderId).in("payment_status", ["paid", "refund_due"]); await db().from("payments").update({ status: "refunded" }).eq("order_id", orderId);
    return rf?.id as string | undefined;
  } catch (e: any) {
    // Razorpay says the payment is already fully refunded (earlier attempt succeeded but we missed the reply): treat as done.
    if (/already.*refund|fully refunded/i.test(String(e?.message))) { await db().from("orders").update({ payment_status: "refunded" }).eq("id", orderId); await db().from("payments").update({ status: "refunded" }).eq("order_id", orderId); return; }
    console.error("[refund] failed", o.code, e?.message); await db().from("orders").update({ payment_status: "refund_due" }).eq("id", orderId);
  }
}
/** Which current statuses may move to each new status. The update below only matches those rows, so two taps or two devices can never apply the same step twice. */
const FROM: Record<string, string[]> = { accepted: ["placed"], preparing: ["accepted"], ready: ["accepted", "preparing"], picked_up: ["ready"], delivered: ["picked_up"], rejected: ["placed"], cancelled: ["pending_payment", "placed", "accepted", "preparing", "ready", "picked_up"] };
/** `admin` lets support skip steps (for example mark delivered from ready) but never reopen a finished order. */
export async function setOrderStatus(orderId: string, status: string, note?: string, admin = false): Promise<string | undefined> {
  const from = admin ? ["pending_payment", "placed", "accepted", "preparing", "ready", "picked_up"] : FROM[status];
  if (!from) return;
  const patch: Record<string, any> = { status };
  if (status === "accepted") patch.accepted_at = new Date().toISOString();
  if (status === "ready") patch.ready_at = new Date().toISOString();
  if (status === "picked_up") patch.picked_up_at = new Date().toISOString();
  if (status === "delivered") { patch.delivered_at = new Date().toISOString(); }
  const { data: o0, error: upErr } = await db().from("orders").update(patch).eq("id", orderId).in("status", from).select("id,code,customer_id,driver_id,delivery_fee_paise,address,payment_method,payment_status,restaurant_id").maybeSingle();
  if (upErr) { console.error("[order] status change failed", orderId, status, upErr.message); return upErr.message; }
  if (!o0) return; // already moved on (double tap, another device, or finished)
  let rname: string | null = null; try { rname = (await db().from("restaurants").select("name").eq("id", o0.restaurant_id).maybeSingle()).data?.name || null; } catch { /* name is only used in messages */ }
  const o: any = { ...o0, restaurants: { name: rname } };
  if (status === "delivered" && o.payment_method === "cod") await db().from("orders").update({ payment_status: "cod_collected" }).eq("id", orderId);
  if (status === "delivered" && o.driver_id) await db().from("orders").update({ driver_pay_paise: riderPay(o.delivery_fee_paise, await getDriverCfg()) }).eq("id", orderId);
  await db().from("order_events").insert({ order_id: orderId, status, note: note || null });
  const rn = (o as any).restaurants?.name; const R: [string, string, string] = [rn || "Restaurant", rn || "रेस्टोरेंट", rn || "રેસ્ટોરન્ટ"];
  const msg: Record<string, [string, string, string]> = { accepted: [`${R[0]} accepted your order`, `${R[1]} ने आपका ऑर्डर स्वीकार किया`, `${R[2]} એ તમારો ઓર્ડર સ્વીકાર્યો`], preparing: [`${R[0]} is preparing your food`, `${R[1]} आपका खाना तैयार कर रहा है`, `${R[2]} તમારું ખાવાનું તૈયાર કરી રહ્યું છે`], ready: [`${R[0]} has your order ready for pickup`, `${R[1]} में आपका ऑर्डर पिकअप के लिए तैयार है`, `${R[2]} માં તમારો ઓર્ડર પિકઅપ માટે તૈયાર છે`], picked_up: ["Your order is on its way", "आपका ऑर्डर रास्ते में है", "તમારો ઓર્ડર રસ્તામાં છે"], delivered: ["Your order was delivered. Enjoy your meal!", "आपका ऑर्डर पहुँच गया। भोजन का आनंद लें!", "તમારો ઓર્ડર પહોંચી ગયો. ભોજનનો આનંદ માણો!"], rejected: [`${R[0]} could not accept your order`, `${R[1]} आपका ऑर्डर स्वीकार नहीं कर सका`, `${R[2]} તમારો ઓર્ડર સ્વીકારી શક્યું નહીં`], cancelled: ["Order cancelled", "ऑर्डर रद्द हुआ", "ઓર્ડર રદ થયો"] };
  if (msg[status]) await notify(o.customer_id, { title: [`Order ${o.code}: ${msg[status][0]}`, `ऑर्डर ${o.code}: ${msg[status][1]}`, `ઓર્ડર ${o.code}: ${msg[status][2]}`], body: note || undefined, href: `/order/${o.code}` });
  // Rider side: offer new orders to riders, tell the assigned rider when food is ready, release them if the order dies.
  const riderUser = o.driver_id ? (await db().from("drivers").select("user_id").eq("id", o.driver_id).maybeSingle()).data?.user_id : null;
  const isPickup = !!(o.address as any)?.pickup;
  if (status === "accepted" && !o.driver_id && !isPickup) await announceToDrivers(o);
  if (status === "ready") {
    if (riderUser) await notify(riderUser, { title: [`Order ${o.code} is ready`, `ऑर्डर ${o.code} तैयार है`, `ઓર્ડર ${o.code} તૈયાર છે`], body: [`Pick it up from ${o.restaurants?.name || "the restaurant"}.`, `${o.restaurants?.name || "रेस्टोरेंट"} से उठाएँ।`, `${o.restaurants?.name || "રેસ્ટોરન્ટ"} પરથી લો.`], href: "/driver" });
    else if (!isPickup) await announceToDrivers(o);
  }
  if ((status === "rejected" || status === "cancelled") && riderUser) await notify(riderUser, { title: [`Order ${o.code} was cancelled`, `ऑर्डर ${o.code} रद्द हो गया`, `ઓર્ડર ${o.code} રદ થયો`], body: ["No pickup needed. Nothing is owed by you.", "पिकअप की ज़रूरत नहीं। आप पर कुछ बकाया नहीं।", "પિકઅપની જરૂર નથી. તમારા પર કંઈ બાકી નથી."], href: "/driver" });
  if ((status === "rejected" || status === "cancelled") && o.payment_status === "paid") await refundOrder(orderId);
}
