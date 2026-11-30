"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { authClient, currentUser } from "@/lib/supabase-server";
import { allow } from "@/lib/ratelimit";
import { clean, isPhone, normPhone, slugify } from "@/lib/format";
import { uploadImage, uploadPrivate } from "@/lib/upload";
import { DAYS } from "@/lib/hours";
import { blockedMedicine } from "@/lib/pharma";
import { notifyAdmins } from "@/lib/notify";
import { requireRestaurant } from "@/lib/session";
import { setOrderStatus, NEXT_STATUS } from "@/lib/orders";
import { createAccount } from "../actions";
import { resolveCity, findArea } from "@/lib/data";
const KINDS: Record<string, string> = { "Restaurant": "restaurant", "Cloud Kitchen": "cloud_kitchen", "Cafe / Bakery": "cafe_bakery", "Grocery / Kirana": "kirana", "Artisan / Handmade": "artisan", "Street goods seller": "street_goods" };
const GOODS = ["kirana", "artisan", "pharmacy", "street_goods"];
const AMD = { minLat: 22.85, maxLat: 23.25, minLng: 72.35, maxLng: 72.75 };
const inAmd = (lat: number, lng: number) => lat > AMD.minLat && lat < AMD.maxLat && lng > AMD.minLng && lng < AMD.maxLng;

export async function registerRestaurant(fd: FormData) {
  if (!(await allow("partner-register", 6, 3600))) redirect("/partner/register?e=rate");
  let user = await currentUser();
  const email = clean(fd.get("email"), 120).toLowerCase(), password = String(fd.get("password") || ""), owner = clean(fd.get("owner_name"), 80), phone = normPhone(clean(fd.get("phone"), 20));
  const name = clean(fd.get("name"), 80), address = clean(fd.get("address"), 240), areaSlug = clean(fd.get("area"), 40), fssai = clean(fd.get("fssai_no"), 20).replace(/\s/g, "");
  const geo = await resolveCity(clean(fd.get("city"), 60)); if (!geo.live) redirect("/partner/register?city=" + encodeURIComponent(geo.name));
  if (name.length < 2 || address.length < 8 || !isPhone(phone) || !areaSlug) redirect("/partner/register?e=invalid");
  const kindSel = KINDS[clean(fd.get("category"), 30)] || "restaurant";
  if (kindSel !== "artisan" && kindSel !== "street_goods" && !/^\d{14}$/.test(fssai)) redirect("/partner/register?e=fssai");
  if (!user) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 8 || owner.length < 2) redirect("/partner/register?e=invalid");
    const err = await createAccount(email, password, owner, phone); if (err) redirect("/partner/register?e=" + err);
    const { error } = await (await authClient()).auth.signInWithPassword({ email, password }); if (error) redirect("/login?next=/partner/register");
    user = await currentUser();
  }
  if (!user) redirect("/login?next=/partner/register");
  const { data: existing } = await db().from("restaurants").select("id").eq("owner_id", user.id).limit(1).maybeSingle();
  if (existing) redirect("/partner/dashboard");
  const area = await findArea(areaSlug); if (!area) redirect("/partner/register?e=invalid");
  let slug = slugify(name); const { data: clash } = await db().from("restaurants").select("id").eq("slug", slug).maybeSingle(); if (clash) slug += "-" + Math.random().toString(36).slice(2, 5);
  const cuisines = clean(fd.get("cuisines"), 120).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const logo = await uploadImage(fd.get("logo"), "logos"), cover = await uploadImage(fd.get("cover"), "covers");
  const { error } = await db().from("restaurants").insert({ owner_id: user.id, slug, name, tagline: clean(fd.get("tagline"), 100) || null, description: clean(fd.get("description"), 600) || null, cuisines, area_id: area.id, address, lat: area.lat, lng: area.lng,
    phone, whatsapp: normPhone(clean(fd.get("whatsapp"), 20)) || phone, contact_email: clean(fd.get("contact_email"), 120) || email || null, fssai_no: fssai || null, gstin: clean(fd.get("gstin"), 15).toUpperCase() || null, owner_name: owner || null,
    veg_only: fd.get("veg_only") === "on", logo_url: logo, cover_url: cover, kind: KINDS[clean(fd.get("category"), 30)] || "restaurant", city: geo.name, pincode: clean(fd.get("pincode"), 6).replace(/\D/g, "") || null });
  if (error) redirect("/partner/register?e=save");
  await db().from("profiles").update({ phone, full_name: owner || undefined }).eq("id", user.id);
  await notifyAdmins({ title: "New restaurant application", body: `${name} (${areaSlug})`, href: "/admin/restaurants" });
  redirect("/partner/dashboard?welcome=1");
}
export async function updateRestaurant(fd: FormData) {
  const { r } = await requireRestaurant();
  const patch: Record<string, any> = { tagline: clean(fd.get("tagline"), 100) || null, description: clean(fd.get("description"), 600) || null, prep_minutes: Math.min(120, Math.max(5, Number(fd.get("prep_minutes")) || 25)),
    min_order_paise: Math.max(0, Math.round((Number(fd.get("min_order")) || 0) * 100)), phone: normPhone(clean(fd.get("phone"), 20)) || r.phone, whatsapp: normPhone(clean(fd.get("whatsapp"), 20)) || null, veg_only: fd.get("veg_only") === "on",
    cuisines: clean(fd.get("cuisines"), 120).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 6) };
  const sent = (k: string) => { const f = fd.get(k); return !!f && typeof f !== "string" && (f as File).size > 0; };
  const logo = await uploadImage(fd.get("logo"), "logos"), cover = await uploadImage(fd.get("cover"), "covers"); if (logo) patch.logo_url = logo; if (cover) patch.cover_url = cover;
  const photoFailed = (sent("logo") && !logo) || (sent("cover") && !cover);
  await db().from("restaurants").update(patch).eq("id", r.id);
  await db().from("restaurants").update({ pickup_enabled: fd.get("pickup_enabled") === "on" }).eq("id", r.id); // separate so a missing column can never block the other settings
  revalidatePath("/partner/dashboard"); if (photoFailed) redirect("/partner/dashboard?err=" + encodeURIComponent("Your details were saved, but the photo could not be uploaded. Use a JPG, PNG or WebP photo and try again.")); redirect("/partner/dashboard?saved=1");
}
export async function toggleOpen() {
  const { r } = await requireRestaurant(); if (r.status !== "approved") return;
  await db().from("restaurants").update({ is_open: !r.is_open }).eq("id", r.id); revalidatePath("/partner/dashboard");
}
export async function addCategory(fd: FormData) {
  const { r } = await requireRestaurant(); const name = clean(fd.get("name"), 60); if (!name) return;
  const { count } = await db().from("menu_categories").select("id", { count: "exact", head: true }).eq("restaurant_id", r.id);
  await db().from("menu_categories").insert({ restaurant_id: r.id, name, sort_order: (count || 0) + 1 }); revalidatePath("/partner/menu");
}
export async function saveItem(fd: FormData) {
  const { r } = await requireRestaurant(); const id = clean(fd.get("id"), 40); const name = clean(fd.get("name"), 80); const price = Math.round(Number(fd.get("price")) * 100);
  if (!name || !(price >= 0) || price > 5000000) redirect("/partner/menu?e=invalid");
  if (r.kind === "pharmacy" && blockedMedicine(name, clean(fd.get("generic_name"), 80), clean(fd.get("composition"), 160))) redirect("/partner/menu?e=blocked");
  const catId = clean(fd.get("category_id"), 40) || null;
  if (catId) { const { data: c } = await db().from("menu_categories").select("id").eq("id", catId).eq("restaurant_id", r.id).maybeSingle(); if (!c) redirect("/partner/menu?e=invalid"); }
  const row: Record<string, any> = { restaurant_id: r.id, name, description: clean(fd.get("description"), 240) || null, price_paise: price, is_veg: fd.get("is_veg") !== "no", category_id: catId, is_available: fd.get("is_available") === "on" };
  const img = await uploadImage(fd.get("image"), "dishes"); if (img) row.image_url = img;
  let itemId = id;
  if (id) await db().from("menu_items").update(row).eq("id", id).eq("restaurant_id", r.id); else { const ins = await db().from("menu_items").insert(row).select("id").maybeSingle(); itemId = ins.data?.id || ""; }
  if (GOODS.includes(r.kind) && itemId) { // store details are saved separately so a missing column can never block the basic save
    const mrp = Math.round(Number(fd.get("mrp")) * 100), stockRaw = clean(fd.get("stock"), 7), stock = stockRaw === "" ? null : Math.max(0, Math.floor(Number(stockRaw)));
    const ex = await db().from("menu_items").update({ brand: clean(fd.get("brand"), 60) || null, pack_size: clean(fd.get("pack_size"), 30) || null, sku: clean(fd.get("sku"), 40) || null, mrp_paise: mrp > 0 && mrp < 5000000 ? mrp : null, stock_qty: stock, ...(stock === 0 ? { is_available: false } : {}) }).eq("id", itemId).eq("restaurant_id", r.id);
    if (r.kind === "pharmacy") { const ph = await db().from("menu_items").update({ generic_name: clean(fd.get("generic_name"), 80) || null, composition: clean(fd.get("composition"), 160) || null, strength: clean(fd.get("strength"), 40) || null, dosage_form: clean(fd.get("dosage_form"), 30) || null, rx_required: fd.get("rx") === "rx" }).eq("id", itemId).eq("restaurant_id", r.id); if (ph.error) console.error("[pharmacy] details not saved (run 15_artisan_pharmacy.sql):", ph.error.message); }
    if (ex.error) console.error("[kirana] item details not saved (run 14_kirana.sql):", ex.error.message);
  }
  revalidatePath("/partner/menu"); redirect("/partner/menu?saved=1");
}
export async function toggleItem(fd: FormData) {
  const { r } = await requireRestaurant(); const id = clean(fd.get("id"), 40);
  const { data: it } = await db().from("menu_items").select("is_available").eq("id", id).eq("restaurant_id", r.id).maybeSingle(); if (!it) return;
  await db().from("menu_items").update({ is_available: !it.is_available }).eq("id", id).eq("restaurant_id", r.id); revalidatePath("/partner/menu");
}
export async function deleteItem(fd: FormData) {
  const { r } = await requireRestaurant(); await db().from("menu_items").delete().eq("id", clean(fd.get("id"), 40)).eq("restaurant_id", r.id); revalidatePath("/partner/menu");
}
/** Restaurant moves an order forward. In phase 1 the restaurant (or Jamva admin) also marks pickup and delivery; the driver app will take over those two steps. */
export async function orderAction(fd: FormData) {
  const { r } = await requireRestaurant(); const id = clean(fd.get("id"), 40), act = clean(fd.get("act"), 20);
  const { data: o } = await db().from("orders").select("id,status").eq("id", id).eq("restaurant_id", r.id).maybeSingle();
  if (!o) redirect("/partner/dashboard?err=" + encodeURIComponent("Order not found for this restaurant (id " + (id || "empty") + ")"));
  if (!act) redirect("/partner/dashboard?err=" + encodeURIComponent("The button tap was not received. Please refresh and try again."));
  let bad: string | undefined;
  const actor = { id: r.owner_id || null, role: "vendor" };
  if (act === "reject" && o.status === "placed") bad = await setOrderStatus(o.id, "rejected", clean(fd.get("reason"), 120) || "Restaurant could not accept this order", false, actor);
  else if (act === "next" && NEXT_STATUS[o.status]) bad = await setOrderStatus(o.id, NEXT_STATUS[o.status], undefined, false, actor);
  else if (act === "pickup" || act === "delivered") bad = "Only the delivery partner marks an order collected or delivered. You can mark it ready, and the partner takes it from there.";
  else if (act === "handover" && o.status === "ready") { const { data: po } = await db().from("orders").select("address").eq("id", o.id).maybeSingle(); if ((po?.address as any)?.pickup) bad = await setOrderStatus(o.id, "delivered", "Customer collected it from the store", true, actor); } // self pickup: customer collected it
  revalidatePath("/partner/dashboard");
  if (!bad) { const { data: after } = await db().from("orders").select("status").eq("id", id).maybeSingle(); if (after?.status === o.status && act !== "reject") bad = `Order is still "${o.status}" after tapping "${act}".`; }
  if (bad) redirect("/partner/dashboard?err=" + encodeURIComponent(bad.slice(0, 200)));
}

/** Easy street-vendor sign-up: name, phone, stall, area, landmark and (optionally) a GPS pin. FSSAI can be added later with Jamva's help. */
export async function registerVendor(fd: FormData) {
  if (!(await allow("vendor-register", 6, 3600))) redirect("/street-vendors/join?e=rate");
  const geo = await resolveCity(clean(fd.get("city"), 60)); if (!geo.live) redirect("/street-vendors/join?city=" + encodeURIComponent(geo.name));
  let user = await currentUser();
  const email = clean(fd.get("email"), 120).toLowerCase(), password = String(fd.get("password") || ""), owner = clean(fd.get("owner_name"), 80), phone = normPhone(clean(fd.get("phone"), 20));
  const name = clean(fd.get("name"), 80), areaSlug = clean(fd.get("area"), 40), landmark = clean(fd.get("landmark"), 120), fssaiStatus = ["have", "applied", "help"].includes(clean(fd.get("fssai_status"), 10)) ? clean(fd.get("fssai_status"), 10) : "help";
  const fssai = clean(fd.get("fssai_no"), 20).replace(/\s/g, "");
  if (name.length < 2 || !isPhone(phone) || !areaSlug || landmark.length < 3) redirect("/street-vendors/join?e=invalid");
  if (fssaiStatus === "have" && !/^\d{14}$/.test(fssai)) redirect("/street-vendors/join?e=fssai");
  if (!user) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 8 || owner.length < 2) redirect("/street-vendors/join?e=invalid");
    const err = await createAccount(email, password, owner, phone); if (err) redirect("/street-vendors/join?e=" + err);
    const { error } = await (await authClient()).auth.signInWithPassword({ email, password }); if (error) redirect("/login?next=/street-vendors/join");
    user = await currentUser();
  }
  if (!user) redirect("/login?next=/street-vendors/join");
  const { data: existing } = await db().from("restaurants").select("id").eq("owner_id", user.id).limit(1).maybeSingle();
  if (existing) redirect("/partner/dashboard");
  const area = await findArea(areaSlug); if (!area) redirect("/street-vendors/join?e=invalid");
  const glat = Number(fd.get("lat")), glng = Number(fd.get("lng")); const pinned = inAmd(glat, glng);
  let slug = slugify(name); const { data: clash } = await db().from("restaurants").select("id").eq("slug", slug).maybeSingle(); if (clash) slug += "-" + Math.random().toString(36).slice(2, 5);
  const cuisines = clean(fd.get("cuisines"), 120).split(",").map((s) => s.trim()).filter(Boolean).slice(0, 6);
  const logo = await uploadImage(fd.get("logo"), "logos");
  const { error } = await db().from("restaurants").insert({ owner_id: user.id, slug, name, kind: "street_vendor", tagline: clean(fd.get("tagline"), 100) || null, cuisines, area_id: area.id, address: `${landmark}, ${areaSlug}`, landmark,
    lat: pinned ? glat : area.lat, lng: pinned ? glng : area.lng, location_updated_at: pinned ? new Date().toISOString() : null, phone, whatsapp: phone, contact_email: email || null, fssai_no: fssaiStatus === "have" ? fssai : null, fssai_status: fssaiStatus,
    owner_name: owner || null, veg_only: fd.get("veg_only") === "on", logo_url: logo, city: geo.name, pincode: clean(fd.get("pincode"), 6).replace(/\D/g, "") || null, prep_minutes: 15 });
  if (error) redirect("/street-vendors/join?e=save");
  await db().from("profiles").update({ phone, full_name: owner || undefined }).eq("id", user.id);
  await notifyAdmins({ title: "New street vendor application", body: `${name} · ${landmark} · FSSAI: ${fssaiStatus}`, href: "/admin/leads" });
  redirect("/partner/dashboard?welcome=1");
}
/** Moves the vendor's live pin (called from the dashboard with the phone's GPS). Returns false if the position is outside Ahmedabad. */
export async function updateLocation(lat: number, lng: number, landmark: string): Promise<boolean> {
  const { r } = await requireRestaurant();
  if (!(typeof lat === "number" && typeof lng === "number") || !inAmd(lat, lng)) return false;
  const lm = String(landmark || "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 120);
  await db().from("restaurants").update({ lat, lng, landmark: lm || r.landmark || null, location_updated_at: new Date().toISOString() }).eq("id", r.id);
  revalidatePath("/partner/dashboard"); return true;
}

/** Bulk catalogue upload for grocery stores. CSV columns: name, brand, pack_size, mrp, price, stock, sku, category, description (header row required). */
function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
    else if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); cell = ""; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row); return rows;
}
export async function importCatalogue(fd: FormData) {
  const { r } = await requireRestaurant(); if (!GOODS.includes(r.kind)) redirect("/partner/menu?e=invalid");
  const f = fd.get("file"); if (!(f instanceof File) || f.size === 0 || f.size > 1_000_000) redirect("/partner/menu?e=csv");
  const rows = parseCsv((await f.text()).replace(/^\uFEFF/, "")); if (rows.length < 2) redirect("/partner/menu?e=csv");
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, "")); const col = (n: string) => head.indexOf(n);
  const ix = { name: col("name"), brand: col("brand"), pack: col("packsize"), mrp: col("mrp"), price: col("price"), stock: col("stock"), sku: col("sku"), cat: col("category"), desc: col("description"), gen: col("genericname"), comp: col("composition"), str: col("strength"), form: col("dosageform"), rx: col("rx") };
  if (ix.name < 0 || ix.price < 0) redirect("/partner/menu?e=csv");
  const { data: cats0 } = await db().from("menu_categories").select("id,name").eq("restaurant_id", r.id); const cats = new Map<string, string>((cats0 || []).map((c: any) => [c.name.toLowerCase(), c.id]));
  const { data: ex0 } = await db().from("menu_items").select("id,sku").eq("restaurant_id", r.id).not("sku", "is", null); const bySku = new Map<string, string>((ex0 || []).map((i: any) => [i.sku, i.id]));
  let ok = 0, bad = 0;
  for (const c of rows.slice(1, 501)) {
    const g = (i: number) => (i >= 0 ? (c[i] || "").trim() : "");
    const name = clean(g(ix.name), 80), price = Math.round(Number(g(ix.price)) * 100), mrp = Math.round(Number(g(ix.mrp)) * 100);
    if (!name || !(price >= 0) || price > 5000000) { bad++; continue; }
    if (r.kind === "pharmacy" && blockedMedicine(name, g(ix.gen), g(ix.comp))) { bad++; continue; }
    let catId: string | null = null; const cn = clean(g(ix.cat), 60);
    if (cn) { catId = cats.get(cn.toLowerCase()) || null; if (!catId) { const ins = await db().from("menu_categories").insert({ restaurant_id: r.id, name: cn, sort_order: cats.size + 1 }).select("id").maybeSingle(); catId = ins.data?.id || null; if (catId) cats.set(cn.toLowerCase(), catId); } }
    const stockRaw = g(ix.stock), stock = stockRaw === "" ? null : Math.max(0, Math.floor(Number(stockRaw)) || 0), sku = clean(g(ix.sku), 40) || null;
    const base = { restaurant_id: r.id, name, description: clean(g(ix.desc), 240) || null, price_paise: price, is_veg: true, category_id: catId, is_available: stock !== 0 };
    const exId = sku ? bySku.get(sku) : undefined;
    const res = exId ? await db().from("menu_items").update(base).eq("id", exId).eq("restaurant_id", r.id).select("id").maybeSingle() : await db().from("menu_items").insert(base).select("id").maybeSingle();
    if (res.error || !res.data?.id) { bad++; continue; }
    await db().from("menu_items").update({ brand: clean(g(ix.brand), 60) || null, pack_size: clean(g(ix.pack), 30) || null, sku, mrp_paise: mrp > 0 && mrp < 5000000 ? mrp : null, stock_qty: stock }).eq("id", res.data.id).eq("restaurant_id", r.id);
    if (r.kind === "pharmacy") await db().from("menu_items").update({ generic_name: clean(g(ix.gen), 80) || null, composition: clean(g(ix.comp), 160) || null, strength: clean(g(ix.str), 40) || null, dosage_form: clean(g(ix.form), 30) || null, rx_required: /^(rx|yes|y|true|1)$/i.test(g(ix.rx)) }).eq("id", res.data.id).eq("restaurant_id", r.id);
    ok++;
  }
  revalidatePath("/partner/menu"); redirect(`/partner/menu?imported=${ok}&skipped=${bad}`);
}

/** Pharmacy onboarding. The pharmacy stays hidden and cannot take orders until an admin has verified BOTH the drug licence and the registered pharmacist. */
export async function registerPharmacy(fd: FormData) {
  if (!(await allow("pharmacy-register", 4, 3600))) redirect("/pharmacy/join?e=rate");
  let user = await currentUser();
  const email = clean(fd.get("email"), 120).toLowerCase(), password = String(fd.get("password") || ""), owner = clean(fd.get("owner_name"), 80), phone = normPhone(clean(fd.get("phone"), 20));
  const name = clean(fd.get("name"), 80), address = clean(fd.get("address"), 240), areaSlug = clean(fd.get("area"), 40);
  const licence = clean(fd.get("drug_licence_no"), 60), pName = clean(fd.get("pharmacist_name"), 80), pReg = clean(fd.get("pharmacist_reg_no"), 40), pCouncil = clean(fd.get("pharmacist_council"), 60);
  const geo = await resolveCity(clean(fd.get("city"), 60)); if (!geo.live) redirect("/pharmacy/join?city=" + encodeURIComponent(geo.name));
  if (name.length < 2 || address.length < 8 || !isPhone(phone) || !areaSlug || licence.length < 5 || pName.length < 3 || pReg.length < 3 || pCouncil.length < 2 || fd.get("declare") !== "on") redirect("/pharmacy/join?e=invalid");
  const licDoc = await uploadPrivate(fd.get("licence_doc"), "licences"); if (!licDoc) redirect("/pharmacy/join?e=doc");
  const pharmDoc = await uploadPrivate(fd.get("pharmacist_doc"), "pharmacists");
  if (!user) {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 8 || owner.length < 2) redirect("/pharmacy/join?e=invalid");
    const err = await createAccount(email, password, owner, phone); if (err) redirect("/pharmacy/join?e=" + err);
    const { error } = await (await authClient()).auth.signInWithPassword({ email, password }); if (error) redirect("/login?next=/pharmacy/join");
    user = await currentUser();
  }
  if (!user) redirect("/login?next=/pharmacy/join");
  const { data: existing } = await db().from("restaurants").select("id").eq("owner_id", user.id).limit(1).maybeSingle(); if (existing) redirect("/partner/dashboard");
  const area = await findArea(areaSlug); if (!area) redirect("/pharmacy/join?e=invalid");
  let slug = slugify(name); const { data: clash } = await db().from("restaurants").select("id").eq("slug", slug).maybeSingle(); if (clash) slug += "-" + Math.random().toString(36).slice(2, 5);
  const logo = await uploadImage(fd.get("logo"), "logos");
  const { error } = await db().from("restaurants").insert({ owner_id: user.id, slug, name, tagline: clean(fd.get("tagline"), 100) || null, area_id: area.id, address, lat: area.lat, lng: area.lng, phone, whatsapp: phone, contact_email: email || null, owner_name: owner || null, logo_url: logo, kind: "pharmacy", city: geo.name, pincode: clean(fd.get("pincode"), 6).replace(/\D/g, "") || null, gstin: clean(fd.get("gstin"), 15).toUpperCase() || null,
    drug_licence_no: licence, drug_licence_doc: licDoc, pharmacist_name: pName, pharmacist_reg_no: pReg, pharmacist_council: pCouncil, pharmacist_doc: pharmDoc });
  if (error) { console.error("[pharmacy] register failed (run 15_artisan_pharmacy.sql?)", error.message); redirect("/pharmacy/join?e=save"); }
  await db().from("profiles").update({ phone, full_name: owner || undefined }).eq("id", user.id);
  await notifyAdmins({ title: "New pharmacy application: verify licence and pharmacist", body: `${name} (${areaSlug}) · licence ${licence}`, href: "/admin/restaurants" });
  redirect("/partner/dashboard?welcome=1");
}

const T = /^\d{2}:\d{2}$/;
export async function saveHours(fd: FormData) {
  const { r } = await requireRestaurant();
  const hours: Record<string, any> = {};
  for (const d of DAYS) {
    const closed = fd.get(d + "_closed") === "on", o = clean(fd.get(d + "_o"), 5), c = clean(fd.get(d + "_c"), 5), bs = clean(fd.get(d + "_bs"), 5), be = clean(fd.get(d + "_be"), 5);
    if (!closed && !(T.test(o) && T.test(c))) redirect("/partner/hours?e=time");
    hours[d] = closed ? { closed: true } : { o, c, ...(T.test(bs) && T.test(be) ? { bs, be } : {}) };
  }
  const closed_dates = clean(fd.get("closed_dates"), 400).split(/[\s,]+/).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).slice(0, 60);
  const { error } = await db().from("restaurants").update({ hours, auto_hours: fd.get("auto_hours") === "on", closed_dates }).eq("id", r.id);
  if (error) { console.error("[hours] save failed (run 17_hours.sql?)", error.message); redirect("/partner/hours?e=save"); }
  revalidatePath("/partner/hours"); revalidatePath("/partner/dashboard"); redirect("/partner/hours?saved=1");
}
export async function pauseStore(fd: FormData) {
  const { r } = await requireRestaurant(); const h = Number(fd.get("hours") || 0);
  const until = h > 0 && h <= 72 ? new Date(Date.now() + h * 3600e3).toISOString() : null;
  const { error } = await db().from("restaurants").update({ paused_until: until }).eq("id", r.id);
  if (error) redirect("/partner/hours?e=save");
  revalidatePath("/partner/hours"); redirect("/partner/hours?saved=1");
}

export async function saveBank(fd: FormData) {
  const { r } = await requireRestaurant();
  const holder = clean(fd.get("bank_holder"), 80), acct = clean(fd.get("bank_account"), 20).replace(/\s/g, ""), ifsc = clean(fd.get("bank_ifsc"), 11).toUpperCase(), upi = clean(fd.get("upi_id"), 60);
  const okBank = /^\d{9,18}$/.test(acct) && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc) && holder.length >= 3, okUpi = /^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(upi);
  if (!okBank && !okUpi) redirect("/partner/earnings?e=bank");
  const changed = acct !== (r.bank_account || "") || ifsc !== (r.bank_ifsc || "") || upi !== (r.upi_id || "");
  const { error } = await db().from("restaurants").update({ bank_holder: holder || null, bank_account: okBank ? acct : null, bank_ifsc: okBank ? ifsc : null, upi_id: okUpi ? upi : null, ...(changed ? { bank_verified: false } : {}) }).eq("id", r.id);
  if (error) { console.error("[bank] save failed (run 18_merchant_payouts.sql?)", error.message); redirect("/partner/earnings?e=save"); }
  if (changed) await notifyAdmins({ title: "Payout details to verify", body: r.name, href: "/admin/payouts" });
  revalidatePath("/partner/earnings"); redirect("/partner/earnings?saved=1");
}
