"use client";
import { useState } from "react";
import { shareRiderPosition } from "@/app/driver/actions";
/** One tap, with the browser's own permission prompt. Used only to offer nearby deliveries first. Nothing is tracked in the background. */
export default function RiderPosition({ title, sub, btn }: { title: string; sub: string; btn: string }) {
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  function go() {
    if (!navigator.geolocation) return setMsg("This phone cannot share its location.");
    setBusy(true); setMsg("");
    navigator.geolocation.getCurrentPosition(async (p) => { const ok = await shareRiderPosition(p.coords.latitude, p.coords.longitude); setMsg(ok ? "Done. You will be offered nearby deliveries first." : "Could not save your position."); setBusy(false); }, () => { setMsg("Location blocked. Allow location for this site in your browser."); setBusy(false); }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  }
  return (<div className="card mt-4 p-4"><p className="font-bold">{title}</p><p className="text-sm text-muted">{sub}</p><button onClick={go} disabled={busy} className="btn btn-dark mt-2 !py-2 text-sm">{busy ? "…" : btn}</button>{msg && <p className="mt-2 text-sm font-semibold">{msg}</p>}</div>);
}
