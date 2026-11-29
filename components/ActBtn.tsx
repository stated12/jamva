"use client";
import { useState, type ReactNode, type MouseEvent as RMouseEvent } from "react";
import { useRouter } from "next/navigation";
/** A button that runs an order or approval action through the server and shows the result right under it (no silent failures). */
export default function ActBtn({ fn, id, act, label, className }: { fn: "order" | "restaurant" | "driver"; id: string; act: string; label: ReactNode; className?: string }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  async function go(e: RMouseEvent<HTMLButtonElement>) {
    const note = (e.currentTarget.closest("form")?.querySelector('input[name="note"]') as HTMLInputElement | null)?.value || "";
    setBusy(true); setMsg({ ok: true, t: "Sending…" });
    try {
      const r = await fetch("/api/act", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fn, id, act, note }) });
      const j = await r.json().catch(() => ({ ok: false, msg: "Unexpected reply (" + r.status + ")" }));
      const t = j.msg || (j.ok ? "Done" : "Failed"); setMsg({ ok: !!j.ok, t }); if (j.ok) router.refresh(); else { try { window.alert("Jamva: " + t); } catch { /* ignore */ } }
    } catch { setMsg({ ok: false, t: "No internet. Please try again." }); try { window.alert("Jamva: no internet or server did not answer."); } catch { /* ignore */ } }
    setBusy(false);
  }
  return (<span className="inline-flex flex-col items-start gap-1"><button type="button" onClick={go} disabled={busy} className={(className || "btn btn-dark") + (busy ? " opacity-60" : "")}>{busy ? "…" : label}</button>{msg && <span className={`text-xs font-bold ${msg.ok ? "text-leaf" : "text-chilli"}`}>{msg.t}</span>}</span>);
}
