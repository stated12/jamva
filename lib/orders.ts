import { db } from "./db";
import { notify, whatsappOrder } from "./notify";
import { rupees } from "./format";
import { awardForDelivered, returnRedeemed, reverseEarn } from "./rewards";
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
  await notify(r?.owner_id, { title: [`New order ${o.code}`, `नया ऑर्डर ${o.code}`, `નવો ઓર્ડર ${o.code}`], body: o.payment_method === "cod" ? [`${rupees(o.total_paise)} · Cash on delivery. Please accept it.`, `${rupees(o.total_paise)} · कैश ऑन डिलीवरी। कृपया स्वीकार करें।`, `${rupees(o.total_paise)} · કેશ ઓન ડિલિવરી. કૃપા કરીને સ્વીકારો.`] : [`${rupees(o.total_paise)} · Paid online. Please accept it.`, `${rupees(o.total_paise)} · ऑनलाइन भुगतान हो चुका। कृपया स्वीकार करें।`, `${rupees(o.total_paise)} · ઑનલાઇન ચુકવણી થઈ ગઈ. કૃપા કરીને સ્વીકારો.`], href: `/partner/dashboard?order=${o.code}#o-${o.code}` });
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
    await db().from("orders").update({ payment_status: "refunded" }).eq("id", orderId).in("payment_status", ["paid", "refund_due"]); await reverseEarn(orderId); await db().from("payments").update({ status: "refunded" }).eq("order_id", orderId);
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
export async function setOrderStatus(orderId: string, status: string, note?: string, admin = false, actor?: { id?: string | null; role: string }): Promise<string | undefined> {
  const from = admin ? ["pending_payment", "placed", "accepted", "preparing", "ready", "picked_up"] : FROM[status];
  if (!from) return;
  const patch: Record<string, any> = { status };
  if (status === "accepted") patch.accepted_at = new Date().toISOString();
  if (status === "ready") patch.ready_at = new Date().toISOString();
  if (status === "picked_up") patch.picked_up_at = new Date().toISOString();
  if (status === "delivered") { patch.delivered_at = new Date().toISOString(); }
  const { data: o0, error: upErr } = await db().from("orders").update(patch).eq("id", orderId).in("status", from).select("id,code,customer_id,driver_id,delivery_fee_paise,address,payment_method,payment_status,restaurant_id,subtotal_paise,total_paise").maybeSingle();
  if (upErr) { console.error("[order] status change failed", orderId, status, upErr.message); return upErr.message; }
  if (!o0) return; // already moved on (double tap, another device, or finished)
  let rname: string | null = null, ownerId: string | null = null, rkind = ""; try { const rr = (await db().from("restaurants").select("name,owner_id,kind").eq("id", o0.restaurant_id).maybeSingle()).data; rname = rr?.name || null; ownerId = rr?.owner_id || null; rkind = rr?.kind || ""; } catch { /* name is only used in messages */ }
  const o: any = { ...o0, restaurants: { name: rname } };
  if (status === "delivered" && o.payment_method === "cod") await db().from("orders").update({ payment_status: "cod_collected" }).eq("id", orderId);
  if (status === "delivered" && o.driver_id) await db().from("orders").update({ driver_pay_paise: riderPay(o.delivery_fee_paise, await getDriverCfg()) }).eq("id", orderId);
  { const ev = await db().from("order_events").insert({ order_id: orderId, status, note: note || null, actor_id: actor?.id || null, actor_role: actor?.role || (admin ? "admin" : null) }); if (ev.error) await db().from("order_events").insert({ order_id: orderId, status, note: note || null }); } // older databases without the actor columns still record the event
  if (status === "delivered") await awardForDelivered(orderId); else if (status === "cancelled" || status === "rejected") await returnRedeemed(orderId);
  const rn = (o as any).restaurants?.name; const R: [string, string, string] = [rn || "Restaurant", rn || "रेस्टोरेंट", rn || "રેસ્ટોરન્ટ"];
  const food = ["restaurant", "cloud_kitchen", "cafe_bakery", "street_vendor", ""].includes(rkind); const pickupOrder = !!(o.address as any)?.pickup; const hasRider = !!o.driver_id;
  const T3 = (a: string, b: string, c: string): [string, string, string] => [a, b, c];
  const msg: Record<string, [string, string, string]> = {
    accepted: pickupOrder ? T3(`${R[0]} accepted your order`, `${R[1]} ने आपका ऑर्डर स्वीकार किया`, `${R[2]} એ તમારો ઓર્ડર સ્વીકાર્યો`) : T3(`${R[0]} accepted your order. Finding a delivery partner near you.`, `${R[1]} ने ऑर्डर स्वीकार किया। आपके पास डिलीवरी पार्टनर ढूँढ रहे हैं।`, `${R[2]} એ ઓર્ડર સ્વીકાર્યો. તમારી નજીક ડિલિવરી પાર્ટનર શોધી રહ્યા છીએ.`),
    preparing: food ? T3(`${R[0]} is preparing your order`, `${R[1]} आपका ऑर्डर तैयार कर रहा है`, `${R[2]} તમારો ઓર્ડર તૈયાર કરી રહ્યું છે`) : T3(`${R[0]} is packing your order`, `${R[1]} आपका ऑर्डर पैक कर रहा है`, `${R[2]} તમારો ઓર્ડર પૅક કરી રહ્યું છે`),
    ready: pickupOrder ? T3(`${R[0]} has your order ready for pickup`, `${R[1]} में आपका ऑर्डर पिकअप के लिए तैयार है`, `${R[2]} માં તમારો ઓર્ડર પિકઅપ માટે તૈયાર છે`) : hasRider ? T3("Your order is ready. Delivery partner is on the way to collect it.", "आपका ऑर्डर तैयार है। डिलीवरी पार्टनर इसे लेने आ रहा है।", "તમારો ઓર્ડર તૈયાર છે. ડિલિવરી પાર્ટનર તે લેવા આવી રહ્યો છે.") : T3("Your order is ready. Waiting for a delivery partner to collect it.", "आपका ऑर्डर तैयार है। डिलीवरी पार्टनर के आने का इंतज़ार है।", "તમારો ઓર્ડર તૈયાર છે. ડિલિવરી પાર્ટનરની રાહ છે."),
    picked_up: T3("Order picked up — on the way to you.", "ऑर्डर उठा लिया गया — आपके पास आ रहा है।", "ઓર્ડર લઈ લીધો — તમારી તરફ આવી રહ્યો છે."),
    delivered: food ? T3("Your order was delivered. Enjoy your meal!", "आपका ऑर्डर पहुँच गया। भोजन का आनंद लें!", "તમારો ઓર્ડર પહોંચી ગયો. ભોજનનો આનંદ માણો!") : T3("Your order was delivered. Thank you for shopping local!", "आपका ऑर्डर पहुँच गया। स्थानीय खरीदारी के लिए धन्यवाद!", "તમારો ઓર્ડર પહોંચી ગયો. સ્થાનિક ખરીદી બદલ આભાર!"),
    rejected: T3(`${R[0]} could not accept your order`, `${R[1]} आपका ऑर्डर स्वीकार नहीं कर सका`, `${R[2]} તમારો ઓર્ડર સ્વીકારી શક્યું નહીં`), cancelled: T3("Order cancelled", "ऑर्डर रद्द हुआ", "ઓર્ડર રદ થયો") };
  if (status === "picked_up" && !pickupOrder && ownerId) await notify(ownerId, { title: [`Order ${o.code} collected by the delivery partner`, `ऑर्डर ${o.code} डिलीवरी पार्टनर ने ले लिया`, `ઓર્ડર ${o.code} ડિલિવરી પાર્ટનરે લઈ લીધો`], body: ["It is now out for delivery. You do not need to do anything more.", "अब यह डिलीवरी के लिए निकल गया है। आपको और कुछ करने की ज़रूरत नहीं।", "હવે તે ડિલિવરી માટે નીકળી ગયો છે. તમારે વધુ કંઈ કરવાની જરૂર નથી."], href: "/partner/dashboard" });
  if (status === "delivered" && ownerId) await notify(ownerId, { title: [`Order ${o.code} completed`, `ऑर्डर ${o.code} पूरा हुआ`, `ઓર્ડર ${o.code} પૂર્ણ થયો`], body: [`${rupees(o.subtotal_paise || 0)} added to your sales.${o.payment_method === "cod" ? " Cash collected." : " Paid online."}`, `${rupees(o.subtotal_paise || 0)} आपकी बिक्री में जुड़ा।${o.payment_method === "cod" ? " नकद मिला।" : " ऑनलाइन भुगतान हुआ।"}`, `${rupees(o.subtotal_paise || 0)} તમારા વેચાણમાં ઉમેરાયા.${o.payment_method === "cod" ? " રોકડ મળી." : " ઑનલાઇન ચુકવણી થઈ."}`], href: "/partner/dashboard" });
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
  if (status === "rejected" || status === "cancelled") { try { const { data: its } = await db().from("order_items").select("item_id,qty").eq("order_id", orderId); for (const x of its || []) if (x.item_id) await db().rpc("return_stock", { p_item: x.item_id, p_qty: x.qty }); } catch { /* stock tracking is optional */ } }
  if ((status === "rejected" || status === "cancelled") && o.payment_status === "paid") {
    await refundOrder(orderId);
    const { data: ro } = await db().from("orders").select("total_paise,payment_status,payment_method").eq("id", orderId).maybeSingle();
    if (ro?.payment_method === "online") await notify(o.customer_id, ro.payment_status === "refunded"
      ? { title: [`Refund started for order ${o.code}`, `ऑर्डर ${o.code} का रिफंड शुरू हुआ`, `ઓર્ડર ${o.code} નો રિફંડ શરૂ થયો`], body: [`${rupees(ro.total_paise)} is on its way back to your original payment method. Banks take 5 to 7 working days.`, `${rupees(ro.total_paise)} आपके मूल भुगतान तरीके में वापस भेजा जा रहा है। बैंक को 5 से 7 कार्यदिवस लगते हैं।`, `${rupees(ro.total_paise)} તમારા મૂળ ચુકવણી માધ્યમમાં પાછા મોકલાઈ રહ્યા છે. બેંકને 5 થી 7 કાર્યદિવસ લાગે છે.`], href: `/order/${o.code}` }
      : { title: [`Refund pending for order ${o.code}`, `ऑर्डर ${o.code} का रिफंड लंबित है`, `ઓર્ડર ${o.code} નો રિફંડ બાકી છે`], body: [`Jamva will refund ${rupees(ro.total_paise)} shortly. You do not need to do anything.`, `Jamva जल्द ${rupees(ro.total_paise)} रिफंड करेगा। आपको कुछ करने की ज़रूरत नहीं।`, `Jamva ટૂંક સમયમાં ${rupees(ro.total_paise)} રિફંડ કરશે. તમારે કંઈ કરવાની જરૂર નથી.`], href: `/order/${o.code}` });
  }
}

let lastSweep = 0;
/** Orders the restaurant never answered within 20 minutes are cancelled here (not silently in SQL), so the customer and the restaurant are notified and a paid order is refunded at once. Safe to call often. */
export async function sweepStaleOrders() {
  if (Date.now() - lastSweep < 60000) return; lastSweep = Date.now();
  try {
    const cutoff = new Date(Date.now() - 20 * 60000).toISOString();
    const { data } = await db().from("orders").select("id,code,restaurant_id").eq("status", "placed").lt("placed_at", cutoff).limit(20);
    for (const o of data || []) {
      const bad = await setOrderStatus(o.id, "cancelled", "Restaurant did not respond in time"); if (bad) continue;
      const { data: r } = await db().from("restaurants").select("owner_id,name").eq("id", o.restaurant_id).maybeSingle();
      if (r?.owner_id) await notify(r.owner_id, { title: [`Order ${o.code} expired`, `ऑर्डर ${o.code} की समय-सीमा खत्म`, `ઓર્ડર ${o.code} ની સમય-મર્યાદા પૂરી`], body: ["It was not accepted within 20 minutes, so it was cancelled and the customer was refunded.", "20 मिनट में स्वीकार नहीं हुआ, इसलिए रद्द कर ग्राहक को रिफंड किया गया।", "20 મિનિટમાં સ્વીકાર્યો નહીં, તેથી રદ કરી ગ્રાહકને રિફંડ કર્યું."], href: "/partner/dashboard" });
    }
  } catch (e: any) { console.error("[sweep]", e?.message || e); }
}
