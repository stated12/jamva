"use client";
import { useRef, useState, type ChangeEvent } from "react";
/** Photo picker that shrinks phone photos (often 4 to 10 MB) to about 1600 px / a few hundred KB before upload, so saving never fails on size. */
export default function ImageField({ name }: { name: string; className?: string }) {
  const ref = useRef<HTMLInputElement>(null); const [info, setInfo] = useState(""); const [prev, setPrev] = useState("");
  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const el = e.target; const f = el.files?.[0]; if (!f) { setInfo(""); setPrev(""); return; }
    if (!f.type.startsWith("image/")) { setInfo("Please choose a photo (JPG, PNG or WebP)."); return; }
    try { setInfo("Preparing photo..."); setPrev((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(f); });
      if (f.type === "image/png" && f.size <= 1.5 * 1024 * 1024) { setInfo(`Photo ready (${Math.round(f.size / 1024)} KB)`); return; } // small PNG logos keep their transparency
      const bmp = await createImageBitmap(f); const sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bmp.width * sc)); c.height = Math.max(1, Math.round(bmp.height * sc));
      const ctx = c.getContext("2d"); if (!ctx) throw new Error("no canvas"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
      const blob: Blob | null = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82)); if (!blob) throw new Error("encode failed");
      const out = new File([blob], (f.name.replace(/\.[^.]+$/, "") || "photo") + ".jpg", { type: "image/jpeg" });
      try { const dt = new DataTransfer(); dt.items.add(out); el.files = dt.files; } catch { /* keep the original photo */ } setInfo(`Photo ready (${Math.round(out.size / 1024)} KB)`);
    } catch { setInfo(f.size > 3 * 1024 * 1024 ? "This photo is too large for this phone. Please pick a smaller one." : ""); }
  }
  const pick = (cam: boolean) => { const el = ref.current; if (!el) return; if (cam) el.setAttribute("capture", "environment"); else el.removeAttribute("capture"); el.click(); };
  return (<><input ref={ref} name={name} type="file" accept="image/*" onChange={onChange} className="sr-only" tabIndex={-1} />
    <div className="flex flex-wrap gap-2"><button type="button" onClick={() => pick(false)} className="btn btn-line !py-2 text-sm">Choose photo</button><button type="button" onClick={() => pick(true)} className="btn btn-line !py-2 text-sm">Take photo</button></div>
    {prev && /* eslint-disable-next-line @next/next/no-img-element */ <img src={prev} alt="Selected photo preview" className="mt-2 h-28 w-auto rounded-xl border border-line object-cover" />}{info && <p className="mt-1 text-xs font-semibold text-muted">{info}</p>}</>);
}
