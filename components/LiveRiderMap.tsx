"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { rt } from "@/lib/realtime";
import { useTr } from "@/components/Lang";
type Info = { state: "none" | "waiting" | "live" | "stale"; lat?: number; lng?: number; updated_at?: string; driver?: string | null };
type P = { lat: number; lng: number };
/**
 * Live map of the delivery partner's actual GPS position (never simulated).
 * The position is read through a server route that checks who may see it, every 10 s while the tab is visible, plus instant updates over Realtime when available.
 * Coordinates older than 90 s are shown dimmed and labelled as the last known place, never as live.
 */
export default function LiveRiderMap({ orderId, dest, shop, phase = "delivery", labels }: { orderId: string; dest: P | null; shop: P | null; phase?: "pickup" | "delivery"; labels: { title: string; waiting: string; updated: string; paused: string } }) {
  const tr = useTr(); const el = useRef<HTMLDivElement>(null); const st = useRef<{ L?: any; map?: any; rider?: any; line?: any; lastRoute?: { at: number; p: P } }>({});
  const [info, setInfo] = useState<Info>({ state: "waiting" }); const [now, setNow] = useState(Date.now()); const [mapErr, setMapErr] = useState(false);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);
  const poll = useCallback(async () => { if (typeof document !== "undefined" && document.hidden) return; try { const r = await fetch("/api/track?order=" + orderId, { cache: "no-store" }); if (r.ok) setInfo(await r.json()); } catch { /* offline: keep what we have, it will be marked stale by age */ } }, [orderId]);
  useEffect(() => {
    poll(); const iv = setInterval(poll, 10000); const vis = () => { if (!document.hidden) poll(); }; document.addEventListener("visibilitychange", vis);
    const sb = rt(); let ch: any;
    try { if (sb) ch = sb.channel("loc-" + orderId + Math.random().toString(36).slice(2, 6)).on("postgres_changes", { event: "*", schema: "public", table: "jm_driver_locations", filter: `order_id=eq.${orderId}` }, () => poll()).subscribe(); } catch { /* polling alone is enough */ }
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", vis); try { sb?.removeChannel(ch); } catch { /* ignore */ } };
  }, [orderId, poll]);
  useEffect(() => {
    let dead = false;
    const draw = () => {
      const L = (window as any).L; if (dead || !L || !el.current || st.current.map) return;
      const start = dest || shop || { lat: 23.03, lng: 72.57 };
      const map = L.map(el.current).setView([start.lat, start.lng], 14); st.current = { L, map };
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
      if (dest) L.circleMarker([dest.lat, dest.lng], { radius: 9, color: "#1f6b43", weight: 3, fillColor: "#fff", fillOpacity: 1 }).addTo(map).bindTooltip(tr(["Delivery address", "डिलीवरी का पता", "ડિલિવરી સરનામું"]));
      if (shop) L.circleMarker([shop.lat, shop.lng], { radius: 8, color: "#7A1D11", weight: 2, fillColor: "#F08A00", fillOpacity: 1 }).addTo(map).bindTooltip(tr(["Pickup", "पिकअप", "પિકઅપ"]));
      setTimeout(() => { try { map.invalidateSize(); } catch { /* ignore */ } }, 300);
    };
    if ((window as any).L) draw(); else {
      if (!document.getElementById("leaflet-css")) { const css = document.createElement("link"); css.id = "leaflet-css"; css.rel = "stylesheet"; css.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"; document.head.appendChild(css); }
      let s = document.getElementById("leaflet-js") as HTMLScriptElement | null; if (!s) { s = document.createElement("script"); s.id = "leaflet-js"; s.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"; s.onerror = () => setMapErr(true); document.body.appendChild(s); } s.addEventListener("load", draw); s.addEventListener("error", () => setMapErr(true));
    }
    return () => { dead = true; try { st.current.map?.remove(); } catch { /* ignore */ } st.current = {}; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const live = info.state === "live", has = (info.state === "live" || info.state === "stale") && info.lat != null && info.lng != null;
  useEffect(() => {
    const { L, map } = st.current; if (!L || !map || !has) return; const pos: P = { lat: info.lat as number, lng: info.lng as number };
    if (!st.current.rider) { st.current.rider = L.marker([pos.lat, pos.lng], { icon: L.divIcon({ className: "", html: '<div style="font-size:26px;line-height:26px">🛵</div>', iconSize: [26, 26], iconAnchor: [13, 13] }) }).addTo(map); try { map.fitBounds(L.latLngBounds([[pos.lat, pos.lng], ...(dest ? [[dest.lat, dest.lng]] : []), ...(shop ? [[shop.lat, shop.lng]] : [])]).pad(0.25)); } catch { map.setView([pos.lat, pos.lng], 15); } }
    else st.current.rider.setLatLng([pos.lat, pos.lng]);
    st.current.rider.setOpacity(live ? 1 : 0.35);
    // Route: road route from the open routing service when reachable, otherwise a straight dashed line. Refreshed at most every 30 s.
    const target = phase === "pickup" ? shop : dest; if (!target || !live) return;
    const prev = st.current.lastRoute; if (prev && Date.now() - prev.at < 30000) return; st.current.lastRoute = { at: Date.now(), p: pos };
    const straight = () => { try { st.current.line?.remove(); st.current.line = L.polyline([[pos.lat, pos.lng], [target.lat, target.lng]], { color: "#F08A00", weight: 3, dashArray: "6 8" }).addTo(map); } catch { /* ignore */ } };
    fetch(`https://router.project-osrm.org/route/v1/driving/${pos.lng},${pos.lat};${target.lng},${target.lat}?overview=full&geometries=geojson`).then((r) => r.json()).then((j) => { const c = j?.routes?.[0]?.geometry?.coordinates; if (!c?.length) return straight(); try { st.current.line?.remove(); st.current.line = L.polyline(c.map((x: number[]) => [x[1], x[0]]), { color: "#1f6b43", weight: 4 }).addTo(map); } catch { /* ignore */ } }).catch(straight);
  }, [info, has, live, phase, dest, shop]);
  const age = info.updated_at ? Math.max(0, Math.round((now - new Date(info.updated_at).getTime()) / 1000)) : null;
  const msg = info.state === "waiting" || info.state === "none" || age === null ? tr(["Waiting for the delivery partner's location…", "डिलीवरी पार्टनर की लोकेशन का इंतज़ार…", "ડિલિવરી પાર્ટનરના લોકેશનની રાહ…"])
    : age > 90 ? tr([`Location temporarily unavailable. Last seen ${Math.max(1, Math.round(age / 60))} min ago.`, `लोकेशन अभी उपलब्ध नहीं। आख़िरी बार ${Math.max(1, Math.round(age / 60))} मिनट पहले दिखा।`, `લોકેશન હમણાં ઉપલબ્ધ નથી. છેલ્લે ${Math.max(1, Math.round(age / 60))} મિનિટ પહેલાં જોવાયો.`]) : labels.updated.replace("{s}", String(age));
  return (<div className="card mt-4 overflow-hidden"><div className="p-4 pb-2"><p className="font-bold">{labels.title}{info.driver ? ` · ${info.driver}` : ""}</p><p className={`text-xs ${live ? "text-muted" : "font-semibold text-chilli"}`}>{msg}</p></div>
    {mapErr ? <p className="m-4 rounded-xl bg-soft p-3 text-sm font-semibold">{tr(["The map could not load. Check your connection and refresh.", "मैप लोड नहीं हो सका। कनेक्शन जाँचकर रिफ़्रेश करें।", "નકશો લોડ થઈ શક્યો નહીં. કનેક્શન ચકાસી રિફ્રેશ કરો."])}</p> : <div ref={el} className="h-72 w-full bg-soft" role="region" aria-label={labels.title} />}</div>);
}
