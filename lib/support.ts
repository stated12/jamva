import type { Tri } from "@/lib/pick";
export const CATS: Record<string, Tri> = {
  order: ["Order issue", "ऑर्डर की समस्या", "ઓર્ડરની સમસ્યા"], payment: ["Payment issue", "भुगतान की समस्या", "ચુકવણીની સમસ્યા"], refund: ["Refund", "रिफ़ंड", "રિફંડ"],
  delivery: ["Delivery complaint", "डिलीवरी शिकायत", "ડિલિવરી ફરિયાદ"], merchant: ["Complaint about a store", "दुकान की शिकायत", "દુકાન વિશે ફરિયાદ"], quality: ["Product quality", "प्रोडक्ट की गुणवत्ता", "પ્રોડક્ટની ગુણવત્તા"],
  pharmacy: ["Pharmacy issue", "फ़ार्मेसी की समस्या", "ફાર્મસીની સમસ્યા"], rewards: ["Rewards", "रिवॉर्ड", "રિવૉર્ડ"], advertising: ["Advertising", "विज्ञापन", "જાહેરાત"], account: ["My account", "मेरा खाता", "મારું ખાતું"], other: ["Something else", "कुछ और", "બીજું કંઈક"],
};
export const STATUS: Record<string, Tri> = { open: ["Open", "खुला", "ખુલ્લું"], assigned: ["Assigned", "सौंपा गया", "સોંપાયું"], in_progress: ["In progress", "प्रगति में", "પ્રગતિમાં"], awaiting_response: ["Waiting for your reply", "आपके जवाब का इंतज़ार", "તમારા જવાબની રાહ"], resolved: ["Resolved", "हल हुआ", "ઉકેલાયું"], closed: ["Closed", "बंद", "બંધ"] };
export const STATUSES = Object.keys(STATUS);
export const PRIORITIES = ["low", "normal", "high", "urgent"];
