/** Picks the English / Hindi / Gujarati text from a [en, hi, gu] triple. Safe to import anywhere (server or client). */
export type Tri = [string, string, string];
export const pick = (lang: string, t: Tri): string => t[lang === "hi" ? 1 : lang === "gu" ? 2 : 0];
/** Order status names in English / Hindi / Gujarati. */
export const STATUS_TRI: Record<string, Tri> = {
  pending_payment: ["Awaiting payment", "भुगतान की प्रतीक्षा", "ચુકવણીની રાહ"], placed: ["Order placed", "ऑर्डर दिया गया", "ઓર્ડર આપ્યો"], accepted: ["Accepted", "स्वीकार किया", "સ્વીકાર્યો"], preparing: ["Preparing", "तैयार हो रहा है", "તૈયાર થાય છે"],
  ready: ["Ready for pickup", "पिकअप के लिए तैयार", "પિકઅપ માટે તૈયાર"], picked_up: ["On the way", "रास्ते में", "રસ્તામાં"], delivered: ["Delivered", "पहुँच गया", "પહોંચી ગયો"], cancelled: ["Cancelled", "रद्द", "રદ"], rejected: ["Declined", "अस्वीकार", "અસ્વીકાર"],
};
