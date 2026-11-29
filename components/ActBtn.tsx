"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
/** A button that runs an order or approval action through the server and shows the result right under it (no silent failures). */
export default function ActBtn({ fn, id, act, label, className }: { fn: "order" | "restaurant" | "driver"; id: string; act: string; label: ReactNode; className?: string }) {
  const router = useRouter(); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null);
  async function go(e: React.MouseEvent<HTMLButtonElement>) {
    const note = (e.currentTarget.closest("form")?.querySelector('input[name="note"]') as HTMLInputElement | null)?.value || "";
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/act", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fn, id, act, note }) });
      const j = await r.json().catch(() => ({ ok: false, msg: "Unexpected reply (" + r.status + ")" }));
      setMsg({ ok: !!j.ok, t: j.msg || (j.ok ? "Done" : "Failed") }); if (j.ok) router.refresh();
    } catch { setMsg({ ok: false, t: "No internet. Please try again." }); }
    setBusy(false);
  }
  return (<span className="inline-flex flex-col items-start gap-1"><button type="button" onClick={go} disabled={busy} className={(className || "btn btn-dark") + (busy ? " opacity-60" : "")}>{busy ? "…" : label}</button>{msg && <span className={`text-xs font-bold ${msg.ok ? "text-leaf" : "text-chilli"}`}>{msg.t}</span>}</span>);
}
