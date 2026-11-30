/** Medicines that must never be listed on Jamva: Schedule H1, Schedule X, narcotic and psychotropic substances, abortion drugs and similar.
 *  This is a safety net on top of the pharmacy's own legal responsibility; it is not a complete legal list. */
const BLOCKED = ["tramadol", "tapentadol", "codeine", "alprazolam", "clonazepam", "diazepam", "lorazepam", "nitrazepam", "zolpidem", "midazolam", "morphine", "fentanyl", "pethidine", "buprenorphine", "pentazocine", "methadone", "ketamine", "oxycodone", "mifepristone", "misoprostol", "mtp kit", "abortion", "sibutramine", "nimesulide", "phenylpropanolamine", "chloramphenicol", "ephedrine", "pseudoephedrine", "dextropropoxyphene", "testosterone", "nandrolone", "oxytocin", "steroid injection", "viagra", "ayurvedic aphrodisiac"];
export function blockedMedicine(...parts: (string | null | undefined)[]): string | null {
  const s = parts.filter(Boolean).join(" ").toLowerCase(); const hit = BLOCKED.find((w) => s.includes(w)); return hit || null;
}
