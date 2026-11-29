import nodemailer from "nodemailer";
import webpush from "web-push";
import { db } from "./db";
import { SITE_URL } from "./env";
import { rupees } from "./format";
/** Notifications go out on every channel that is configured; missing channels are skipped silently and never block an order.
 *  1) In-app (always)  2) Web push (VAPID keys)  3) Email (SMTP)  4) WhatsApp (Meta Cloud API, approved template) */
import { pick, type Tri } from "./pick";
type N = { title: string; body?: string; href?: string };
/** Text that may be given as [English, Hindi, Gujarati]; resolved to the recipient's language. */
export type NIn = { title: string | Tri; body?: string | Tri; href?: string };
const res = (v: string | Tri | undefined, lang: string) => (Array.isArray(v) ? pick(lang, v) : v);
let mailer: any;
function smtp() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return (mailer ||= nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587), secure: process.env.SMTP_PORT === "465", auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } }));
}
async function email(to: string, n: N) {
  const t = smtp(); if (!t || !to) return;
  const link = n.href ? `${SITE_URL}${n.href}` : SITE_URL;
  const body = esc(n.body || "").replace(/\n/g, "<br>");
  const html = `<!doctype html><html><body style="margin:0;background:#FFF8EE;padding:24px 12px;font-family:Arial,Helvetica,sans-serif;color:#211A17"><table role="presentation" width="100%" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #EADFCB;border-radius:16px;overflow:hidden"><tr><td style="background:#7A1D11;padding:18px 24px"><img src="${SITE_URL}/icons/icon-192.png" width="36" height="36" alt="" style="vertical-align:middle;border-radius:8px"> <span style="font-size:24px;font-weight:bold;color:#FFF8EE;vertical-align:middle;margin-left:8px">jamva</span></td></tr><tr><td style="padding:24px"><h2 style="margin:0 0 10px;font-size:20px;color:#D7391F">${esc(n.title)}</h2><p style="margin:0 0 20px;font-size:15px;line-height:1.5">${body}</p><a href="${link}" style="display:inline-block;background:#F08A00;color:#ffffff;font-weight:bold;padding:12px 22px;border-radius:999px;text-decoration:none">Open Jamva</a></td></tr><tr><td style="padding:14px 24px;background:#FFF8EE;font-size:12px;color:#7a6a5e">Jamva &middot; Ahmedabad &middot; Zero commission, one honest delivery fee.<br>Questions? Reply to this email or write to ${process.env.SMTP_REPLY_TO || "support@jamva.in"}.</td></tr></table></body></html>`;
  await t.sendMail({ from: process.env.SMTP_FROM || `Jamva <${process.env.SMTP_USER}>`, replyTo: process.env.SMTP_REPLY_TO || undefined, to, subject: n.title, text: `${n.body || ""}\n\n${link}\n\n— Jamva, Ahmedabad`, html });
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] as string));
export async function push(userId: string, n: N) {
  const stats = { configured: false, subs: 0, sent: 0, errors: [] as string[] };
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY, priv = process.env.VAPID_PRIVATE_KEY; if (!pub || !priv) { if (!priv) stats.errors.push("VAPID_PRIVATE_KEY is not set on the server"); return stats; }
  stats.configured = true;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:support@jamva.in", pub, priv);
  const { data } = await db().from("push_subscriptions").select("*").eq("user_id", userId);
  stats.subs = (data || []).length;
  await Promise.all((data || []).map(async (s: any) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title: n.title, body: n.body || "", href: n.href || "/" }), { urgency: "high", TTL: 3600 }); stats.sent++; }
    catch (e: any) { stats.errors.push(`${e?.statusCode || ""} ${String(e?.body || e?.message || e).slice(0, 120)}`); console.error("[push]", e?.statusCode, e?.body || e?.message); if (e?.statusCode === 404 || e?.statusCode === 410) await db().from("push_subscriptions").delete().eq("id", s.id); }
  }));
  return stats;
}
/** WhatsApp Cloud API template message (business-initiated messages must use an approved template with {{1}} = order code, {{2}} = amount). */
export async function whatsappOrder(to: string | null | undefined, code: string, totalPaise: number) {
  const token = process.env.WHATSAPP_TOKEN, id = process.env.WHATSAPP_PHONE_ID, tpl = process.env.WHATSAPP_TEMPLATE_NEW_ORDER; if (!token || !id || !tpl || !to) return;
  const num = "91" + to.replace(/\D/g, "").replace(/^91/, "");
  try { await fetch(`https://graph.facebook.com/v20.0/${id}/messages`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messaging_product: "whatsapp", to: num, type: "template", template: { name: tpl, language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" }, components: [{ type: "body", parameters: [{ type: "text", text: code }, { type: "text", text: rupees(totalPaise) }] }] } }) }); } catch { /* never block */ }
}
export async function notify(userId: string | null | undefined, input: NIn) {
  if (!userId) return;
  try {
    let lang = "en"; try { const { data: pr } = await db().from("profiles").select("lang").eq("id", userId).maybeSingle(); lang = (pr as any)?.lang || "en"; } catch { /* column not added yet */ }
    const n: N = { title: res(input.title, lang) as string, body: res(input.body, lang), href: input.href };
    await db().from("notifications").insert({ user_id: userId, title: n.title, body: n.body || null, href: n.href || null });
    const { data } = await db().auth.admin.getUserById(userId);
    await Promise.allSettled([push(userId, n), email(data?.user?.email || "", n)]);
  } catch (e: any) { console.error("[notify]", e?.message || e); }
}
export async function notifyAdmins(n: NIn) {
  try { const { data } = await db().from("profiles").select("id").eq("role", "admin"); await Promise.allSettled((data || []).map((a: any) => notify(a.id, n))); } catch { /* ignore */ }
}
