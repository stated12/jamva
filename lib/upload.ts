import { db, BUCKET } from "./db";
import { supabaseUrl } from "./env";
const IMG = ["image/jpeg", "image/png", "image/webp", "image/avif"];
/** Image upload (max 3 MB; serverless request limit is 4 MB). Returns the public URL or null. */
export async function uploadImage(file: FormDataEntryValue | null, folder: string): Promise<string | null> {
  if (!file || typeof file === "string" || !(file as File).size) return null; const f = file as File;
  if (!IMG.includes(f.type) || f.size > 3 * 1024 * 1024) { console.error("[upload] image rejected", folder, f.type, f.size); return null; }
  const ext = f.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await db().storage.from(BUCKET).upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false });
  if (error) console.error("[upload] image failed", folder, error.message);
  return error ? null : `${supabaseUrl()}/storage/v1/object/public/${BUCKET}/${path}`;
}

const DOC = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
/** Licence and certificate upload to the PRIVATE bucket (PDF or image, max 3 MB). Returns the storage path, never a public link. */
export async function uploadPrivate(file: FormDataEntryValue | null, folder: string): Promise<string | null> {
  if (!file || typeof file === "string" || !(file as File).size) return null; const f = file as File;
  if (!DOC.includes(f.type) || f.size > 3 * 1024 * 1024) return null;
  const ext = f.type === "application/pdf" ? "pdf" : f.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await db().storage.from("jm-private").upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false });
  return error ? null : path;
}
/** 10-minute link for an admin to view a private document. */
export async function signedDocUrl(path: string | null | undefined): Promise<string | null> {
  if (!path) return null; const { data } = await db().storage.from("jm-private").createSignedUrl(path, 600); return data?.signedUrl || null;
}
