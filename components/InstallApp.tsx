"use client";
import { useEffect, useState } from "react";
/** Install button for a PWA: uses the browser install prompt where available and shows Add to Home Screen steps on iPhone. */
export default function InstallApp({ label, className = "btn btn-primary" }: { label: string; className?: string }) {
  const [ev, setEv] = useState<any>(null); const [ios, setIos] = useState(false); const [installed, setInstalled] = useState(false); const [help, setHelp] = useState(false);
  useEffect(() => {
    const ua = navigator.userAgent; setIos(/iPhone|iPad|iPod/i.test(ua) && !(window as any).MSStream);
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone === true);
    const w = window as any; if (w.__jvInstall) setEv(w.__jvInstall);
    const h = (e: any) => { e.preventDefault(); w.__jvInstall = e; setEv(e); }; const r = () => setEv(w.__jvInstall); window.addEventListener("beforeinstallprompt", h); window.addEventListener("jv-install-ready", r);
    const d = () => setInstalled(true); window.addEventListener("appinstalled", d);
    return () => { window.removeEventListener("beforeinstallprompt", h); window.removeEventListener("jv-install-ready", r); window.removeEventListener("appinstalled", d); };
  }, []);
  if (installed) return <span className="chip bg-leaf-soft text-leaf">✓ App installed on this device</span>;
  const [diag, setDiag] = useState("");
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
    {help && <div className="mt-3 max-w-sm rounded-xl bg-soft p-3 text-sm text-ink">{diag && <p className="mb-2 text-xs text-muted">{diag}</p>}{ios ? <>On iPhone: tap the <b>Share</b> button in Safari, then <b>Add to Home Screen</b>.</> : <>Open your browser menu (⋮) and tap <b>Install app</b> or <b>Add to Home screen</b>. If you do not see it, open this page in Chrome.</>}</div>}</div>);
}
