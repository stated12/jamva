"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Closes any open <details> dropdown in the header when a link inside it is tapped, when you tap outside it, or when the page changes. */
export default function MenuCloser() {
  const path = usePathname();
  useEffect(() => { document.querySelectorAll("header details[open]").forEach((d) => d.removeAttribute("open")); }, [path]);
  useEffect(() => {
    const h = (e: Event) => {
      const t = e.target as HTMLElement | null;
      document.querySelectorAll<HTMLDetailsElement>("header details[open]").forEach((d) => {
        if (!d.contains(t)) d.removeAttribute("open");
        else if (t?.closest("a,button") && !t.closest("summary")) setTimeout(() => d.removeAttribute("open"), 0);
      });
    };
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);
  return null;
}
