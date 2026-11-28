"use client";
import { createContext, useContext } from "react";
import { pick, type Tri } from "@/lib/pick";
const C = createContext("en");
/** Gives client components the visitor's language (set once in the layout from the jv_lang cookie). */
export function LangProvider({ lang, children }: { lang: string; children: React.ReactNode }) { return <C.Provider value={lang}>{children}</C.Provider>; }
export const useLang = () => useContext(C);
/** useTr()(["English","हिन्दी","ગુજરાતી"]) returns the text for the current language. */
export const useTr = () => { const l = useContext(C); return (t: Tri) => pick(l, t); };
/** <Tr t={[en, hi, gu]} /> renders the text for the current language; works inside server and client components. */
export function Tr({ t }: { t: Tri }) { const l = useContext(C); return <>{pick(l, t)}</>; }
