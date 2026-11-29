"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useTr } from "./Lang";
type N = { id: string; title: string; body: string | null; href: string | null; is_read: boolean; created_at: string };
export default function Bell() {
  const tr = useTr();
  const [items, setItems] = useState<N[]>([]); const [unread, setUnread] = useState(0); const [open, setOpen] = useState(false);
  async function load() { try { const r = await (await fetch("/api/notifications", { cache: "no-store" })).json(); setItems(r.items || []); setUnread(r.unread || 0); } catch { /* offline */ } }
  useEffect(() => { load(); const t = setInterval(load, 12000); const v = () => { if (!document.hidden) load(); }; document.addEventListener("visibilitychange", v); return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); }; }, []);
  async function dismiss(id: string) { setItems((l) => l.filter((x) => x.id !== id)); try { await fetch("/api/notifications?id=" + encodeURIComponent(id), { method: "DELETE" }); } catch { /* ignore */ } }
  async function clearAll() { setItems([]); setUnread(0); try { await fetch("/api/notifications", { method: "DELETE" }); } catch { /* ignore */ } }
  const box = useRef<HTMLDivElement>(null); const seen = useRef<string[]>([]);
  /** Closing the list removes what you have just looked at, so only new alerts remain next time. */
  function closeSeen() { const ids = seen.current; seen.current = []; setOpen(false); if (!ids.length) return; setItems((l) => l.filter((x) => !ids.includes(x.id))); ids.forEach((id) => { fetch("/api/notifications?id=" + encodeURIComponent(id), { method: "DELETE" }).catch(() => {}); }); }
  useEffect(() => { if (!open) return; const h = (e: Event) => { if (box.current && !box.current.contains(e.target as Node)) closeSeen(); }; document.addEventListener("click", h, true); return () => document.removeEventListener("click", h, true); }); // eslint-disable-line react-hooks/exhaustive-deps
  async function toggle() { if (open) return closeSeen(); seen.current = items.map((x) => x.id); setOpen(true); if (unread) { await fetch("/api/notifications", { method: "POST" }); setUnread(0); } }
  return (<div ref={box} className="relative"><button onClick={toggle} aria-label="Notifications" className="relative rounded-full p-2 hover:bg-soft"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>{unread > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-chilli px-1 text-[11px] font-extrabold text-white">{unread}</span>}</button>
    {open && <div className="absolute right-0 z-50 mt-2 w-80 max-w-[90vw] overflow-hidden rounded-2xl border border-line bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-line px-4 py-2"><p className="text-sm font-extrabold">{tr(["Notifications", "सूचनाएँ", "સૂચનાઓ"])}</p>{items.length > 0 && <button onClick={clearAll} className="text-xs font-bold text-chilli">{tr(["Clear all", "सब हटाएँ", "બધું દૂર કરો"])}</button>}</div>
      <div className="max-h-96 divide-y divide-line overflow-auto">{items.length === 0 && <p className="p-4 text-sm text-muted">{tr(["Nothing yet. Order updates will appear here.", "अभी कुछ नहीं। ऑर्डर अपडेट यहाँ दिखेंगे।", "હજી કંઈ નથી. ઓર્ડર અપડેટ અહીં દેખાશે."])}</p>}{items.map((n) => (<Link key={n.id} href={n.href || "/"} onClick={() => { seen.current = seen.current.filter((x) => x !== n.id); setOpen(false); void dismiss(n.id); }} className={`block px-4 py-3 text-sm hover:bg-soft ${n.is_read ? "" : "bg-cream"}`}><p className="font-bold">{n.title}</p>{n.body && <p className="text-muted">{n.body}</p>}</Link>))}</div></div>}</div>);
}
