"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";
import { allow } from "@/lib/ratelimit";
import { clean } from "@/lib/format";
export async function applyReferral(fd: FormData) {
  const me = await requireUser("/rewards");
  if (!(await allow("referral", 6, 3600, me.id))) redirect("/rewards?e=rate");
  const code = clean(fd.get("code"), 12).toUpperCase(); if (!/^J[A-Z0-9]{7}$/.test(code)) redirect("/rewards?e=code");
  const { data: mine } = await db().from("profiles").select("referred_by").eq("id", me.id).maybeSingle(); if (mine?.referred_by) redirect("/rewards?e=already");
  const { count } = await db().from("orders").select("id", { count: "exact", head: true }).eq("customer_id", me.id).eq("status", "delivered"); if ((count || 0) > 0) redirect("/rewards?e=late");
  const { data: ref } = await db().from("profiles").select("id").eq("referral_code", code).maybeSingle(); if (!ref || ref.id === me.id) redirect("/rewards?e=code");
  const { error } = await db().from("profiles").update({ referred_by: ref.id }).eq("id", me.id).is("referred_by", null); if (error) redirect("/rewards?e=save");
  revalidatePath("/rewards"); redirect("/rewards?ok=1");
}
