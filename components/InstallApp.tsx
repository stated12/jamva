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
    const key = "jv-installed:" + (document.querySelector('link[rel="manifest"]')?.getAttribute("href") || "app");
    try { if (localStorage.getItem(key)) setInstalled(true); } catch { /* ignore */ }
    try { (navigator as any).getInstalledRelatedApps?.().then((l: any[]) => { const m = document.querySelector('link[rel="manifest"]')?.getAttribute("href") || ""; if (l?.some((a) => (a.url || "").endsWith(m))) { setInstalled(true); try { localStorage.setItem(key, "1"); } catch { /* ignore */ } } }).catch(() => {}); } catch { /* ignore */ }
    const d = () => { setInstalled(true); try { localStorage.setItem(key, "1"); } catch { /* ignore */ } }; window.addEventListener("appinstalled", d);
    return () => { window.removeEventListener("beforeinstallprompt", h); window.removeEventListener("jv-install-ready", r); window.removeEventListener("appinstalled", d); };
  }, []);
  if (installed) return <span className="chip bg-leaf-soft text-leaf">{tr(["✓ App installed on this device", "✓ ऐप इस डिवाइस पर इंस्टॉल है", "✓ એપ આ ડિવાઇસ પર ઇન્સ્ટોલ છે"])}</span>;
  async function go() {
    const w = window as any; let e = ev || w.__jvInstall;
    if (!e) { // the browser may still be deciding: make sure the service worker is running and wait a moment
      try { if ("serviceWorker" in navigator) { const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register("/sw.js")); await navigator.serviceWorker.ready; void reg; } } catch { /* ignore */ }
      await new Promise((r) => setTimeout(r, 1500)); e = w.__jvInstall;
    }
    if (e) { e.prompt(); const c = await e.userChoice; w.__jvInstall = null; setEv(null); if (c?.outcome === "accepted") { setInstalled(true); try { localStorage.setItem("jv-installed:" + (document.querySelector('link[rel="manifest"]')?.getAttribute("href") || "app"), "1"); } catch { /* ignore */ } } return; }
    const sw = "serviceWorker" in navigator ? (await navigator.serviceWorker.getRegistration()) : null;
    const man = document.querySelector('link[rel="manifest"]')?.getAttribute("href") || "none";
    void sw; void man; setHelp(true);
  }
  return (<div><button onClick={go} className={className}>{label}</button>
    {help && <div className="mt-3 max-w-sm rounded-xl bg-soft p-3 text-sm text-ink">{ios ? tr(["On iPhone: tap the Share button in Safari, then Add to Home Screen.", "iPhone में: Safari में Share बटन दबाएँ, फिर Add to Home Screen चुनें।", "iPhone માં: Safari માં Share બટન દબાવો, પછી Add to Home Screen પસંદ કરો."]) : tr(["If you already installed it, open it from your home screen. Otherwise open your browser menu (⋮) and tap Install app or Add to Home screen (use Chrome).", "अगर पहले से इंस्टॉल है तो होम स्क्रीन से खोलें। नहीं तो ब्राउज़र मेन्यू (⋮) में Install app या Add to Home screen दबाएँ (Chrome में)।", "જો પહેલેથી ઇન્સ્ટોલ હોય તો હોમ સ્ક્રીનથી ખોલો. નહીંતર બ્રાઉઝર મેનુ (⋮) માં Install app અથવા Add to Home screen દબાવો (Chrome માં)."])}</div>}</div>);
}
