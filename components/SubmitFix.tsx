"use client";
import { useEffect } from "react";
/** Some phones do not pass the tapped button's name and value to form actions (Accept, Approve and Decline then do nothing).
 *  Before the form is sent, copy the tapped button's name and value into a hidden field so the server always knows which button was tapped. */
export default function SubmitFix() {
  useEffect(() => {
    const h = (e: Event) => {
      const ev = e as SubmitEvent; const f = ev.target as HTMLFormElement | null; const s = ev.submitter as HTMLButtonElement | null;
      if (!f || !s || !s.name) return;
      f.querySelectorAll("input[data-sf]").forEach((x) => x.remove());
      const i = document.createElement("input"); i.type = "hidden"; i.name = s.name; i.value = s.value; i.setAttribute("data-sf", "1"); f.appendChild(i);
    };
    document.addEventListener("submit", h, true);
    return () => document.removeEventListener("submit", h, true);
  }, []);
  return null;
}
