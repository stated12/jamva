/** Picks the English / Hindi / Gujarati text from a [en, hi, gu] triple. Safe to import anywhere (server or client). */
export type Tri = [string, string, string];
export const pick = (lang: string, t: Tri): string => t[lang === "hi" ? 1 : lang === "gu" ? 2 : 0];
