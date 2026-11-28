"use client";
import { useEffect, useState } from "react";
import { useTr } from "./Lang";
/** Install button for a PWA: uses the browser install prompt where available and shows Add to Home Screen steps on iPhone. */
export default function InstallApp({ label, className = "btn btn-primary" }: { label: string; className?: string }) {
  const tr = useTr(); const [ev, setEv] = useState<any>(null); const [ios, setIos] = useState(false); const [installed, setInstalled] = useState(false); const [help, setHelp] = useState(false); const [diag, setDiag] = useState("");
  useEffect(() => {
    const ua = navigator.userAgent; setIos(/iPhone|iPad|iPod/i.test(ua) && !(window as any).MSStream);
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true);
    const w = window as any; if (w.__jvInstall) setEv(w.__jvInstall);
    const h = (e: any) => { e.preventDefault(); w.__jvInstall = e; setEv(e); }; const r = () => setEv(w.__jvInstall); window.addEventListener("beforeinstallprompt", h); window.addEventListener("jv-install-ready", r);
    const d = () => setInstalled(true); window.addEventListener("appinstalled", d);
    return () => { window.removeEventListener("beforeinstallprompt", h); window.removeEventListener("jv-install-ready", r); window.removeEventListener("appinstalled", d); };
  }, []);
  if (installed) return <span className="chip bg-leaf-soft text-leaf">{tr(["✓ App installed on this device", "✓ ऐप इस डिवाइस पर इंस्टॉल है", "✓ એપ આ ડિવાઇસ પર ઇન્સ્ટોલ છે"])}</span>;
  async function go() {
    const w = window as any; let e = ev || w.__jvInstall;
    if (!e) { // the browser may still be deciding: make sure the service worker is running and wait a moment
      try { if ("serviceWorker" in navigator) { const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register("/sw.js")); await navigator.serviceWorker.ready; void reg; } } catch { /* ignore */ }
      await new Promise((r) => setTimeout(r, 1500)); e = w.__jvInstall;
    }
    if (e) { e.prompt(); await e.userChoice; w.__jvInstall = null; setEv(null); return; }
    const sw = "serviceWorker" in navigator ? (await navigator.serviceWorker.getRegistration()) : null;
    const man = document.querySelector('link[rel="manifest"]')?.getAttribute("href") || "none";
    setDiag(`Check: https ${location.protocol === "https:" ? "yes" : "no"}, service worker ${sw ? "yes" : "no"}, manifest ${man}`); setHelp(true);
  }
  return (<div><button onClick={go} className={className}>{label}</button>
    {help && <div className="mt-3 max-w-sm rounded-xl bg-soft p-3 text-sm text-ink">{diag && <p className="mb-2 text-xs text-muted">{diag}</p>}{ios ? tr(["On iPhone: tap the Share button in Safari, then Add to Home Screen.", "iPhone में: Safari में Share बटन दबाएँ, फिर Add to Home Screen चुनें।", "iPhone માં: Safari માં Share બટન દબાવો, પછી Add to Home Screen પસંદ કરો."]) : tr(["Open your browser menu (⋮) and tap Install app or Add to Home screen. If you do not see it, open this page in Chrome.", "ब्राउज़र का मेन्यू (⋮) खोलें और Install app या Add to Home screen दबाएँ। न दिखे तो यह पेज Chrome में खोलें।", "બ્રાઉઝરનું મેનુ (⋮) ખોલો અને Install app અથવા Add to Home screen દબાવો. ન દેખાય તો આ પેજ Chrome માં ખોલો."])}</div>}</div>);
}
