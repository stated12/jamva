"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean } from "@/lib/format";
import { notifyAdmins } from "@/lib/notify";
import { CATS } from "@/lib/support";
export async function createTicket(fd: FormData) {
  const me = await requireUser("/support");
  if (!(await allow("ticket", 5, 3600, me.id))) redirect("/support?e=rate");
  const category = clean(fd.get("category"), 20), subject = clean(fd.get("subject"), 120), body = clean(fd.get("body"), 2000), oc = clean(fd.get("order_code"), 20).toUpperCase();
  if (!CATS[category] || subject.length < 4 || body.length < 10) redirect("/support?e=invalid");
  let orderId: string | null = null;
  if (oc) { // only link an order the person is really part of
    const { data: o } = await db().from("orders").select("id,customer_id,restaurants:jm_restaurants(owner_id)").eq("code", oc).maybeSingle();
    if (o && (o.customer_id === me.id || (o as any).restaurants?.owner_id === me.id)) orderId = o.id;
  }
  for (let i = 0; i < 4; i++) {
    const code = "T" + String(Math.floor(100000 + Math.random() * 900000));
    const { data: t, error } = await db().from("tickets").insert({ code, user_id: me.id, category, subject, order_id: orderId }).select("id,code").single();
    if (error) { if (error.code === "23505") continue; console.error("[support] create failed (run 20_support.sql?)", error.message); redirect("/support?e=save"); }
    await db().from("ticket_messages").insert({ ticket_id: t.id, author_id: me.id, author_role: "user", body });
    await notifyAdmins({ title: "New support ticket: " + CATS[category][0], body: `${t.code} · ${subject}`, href: "/admin/support/" + t.code });
    revalidatePath("/support"); redirect("/support/" + t.code);
  }
  redirect("/support?e=save");
}
export async function replyTicket(fd: FormData) {
  const me = await requireUser("/support"); const code = clean(fd.get("code"), 12), body = clean(fd.get("body"), 2000);
  if (!(await allow("ticket-reply", 20, 3600, me.id))) redirect("/support/" + code + "?e=rate");
  const { data: t } = await db().from("tickets").select("id,user_id,status,subject,code").eq("code", code).maybeSingle(); if (!t || t.user_id !== me.id) redirect("/support");
  if (body.length < 2) redirect("/support/" + code + "?e=invalid");
  await db().from("ticket_messages").insert({ ticket_id: t.id, author_id: me.id, author_role: "user", body });
  await db().from("tickets").update({ status: t.status === "closed" ? "open" : t.status === "awaiting_response" || t.status === "resolved" ? "in_progress" : t.status, updated_at: new Date().toISOString(), resolved_at: null }).eq("id", t.id);
  await notifyAdmins({ title: "Customer replied on " + t.code, body: t.subject, href: "/admin/support/" + t.code });
  revalidatePath("/support/" + code); redirect("/support/" + code);
}
export async function closeTicket(fd: FormData) {
  const me = await requireUser("/support"); const code = clean(fd.get("code"), 12);
  await db().from("tickets").update({ status: "closed", updated_at: new Date().toISOString() }).eq("code", code).eq("user_id", me.id);
  revalidatePath("/support"); redirect("/support/" + code);
}
