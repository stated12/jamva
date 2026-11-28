"use client";
import { useState } from "react";
import { openRzp } from "@/components/PayButton";
/** Rider Care Fund donation box: preset amounts, any other amount, optional name and message, then Razorpay checkout. */
export default function DonateForm({ labels }: { labels: { amount: string; other: string; name: string; note: string; pay: string; unavail: string; fail: string; range: string } }) {
  const [amt, setAmt] = useState(250); const [custom, setCustom] = useState(""); const [name, setName] = useState(""); const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState("");
  const value = custom ? Math.floor(Number(custom)) || 0 : amt;
  async function go() {
    if (value < 10 || value > 50000) return setMsg(labels.range);
    setBusy(true); setMsg("");
    try {
      const r = await (await fetch("/api/donate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: value, name, note }) })).json();
      if (!r.ok) { setMsg(r.error === "range" ? labels.range : labels.unavail); return setBusy(false); }
      await openRzp(r, "Jamva Rider Care Fund", "/donate?thanks=1", { name }, () => setBusy(false), () => { setBusy(false); setMsg(labels.fail); });
    } catch { setMsg(labels.unavail); setBusy(false); }
  }
  return (<div className="card mt-6 space-y-4 p-5"><div><p className="label">{labels.amount}</p><div className="flex flex-wrap gap-2">{[100, 250, 500, 1000, 2500].map((a) => <button key={a} type="button" onClick={() => { setAmt(a); setCustom(""); }} className={`chip !px-4 !py-2 text-sm ${!custom && amt === a ? "!bg-ink text-white" : "border border-line bg-white"}`}>₹{a}</button>)}</div>
    <input value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" placeholder={labels.other} className="input mt-3" /></div>
    <div><label className="label">{labels.name}</label><input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="input" autoComplete="name" /></div>
    <div><label className="label">{labels.note}</label><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} className="input" /></div>
    <button onClick={go} disabled={busy} className="btn btn-primary w-full">{busy ? "…" : labels.pay.replace("{amt}", String(value || 0))}</button>{msg && <p className="text-sm font-semibold text-chilli">{msg}</p>}</div>);
}
