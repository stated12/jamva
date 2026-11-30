/** Opening hours. The schedule can only CLOSE a store; it never opens one the owner has switched off. */
export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type DaySlot = { closed?: boolean; o?: string; c?: string; bs?: string; be?: string };
export type Hours = Partial<Record<(typeof DAYS)[number], DaySlot>>;
const TZ = "Asia/Kolkata";
const mins = (s?: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ""); return m ? +m[1] * 60 + +m[2] : null; };
function istParts(now: Date) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const g = (t: string) => f.find((p) => p.type === t)?.value || "";
  const day = DAYS[["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday"))];
  return { day, date: `${g("year")}-${g("month")}-${g("day")}`, min: +g("hour") * 60 + +g("minute") };
}
function within(s: DaySlot | undefined, m: number, prev: boolean) {
  if (!s || s.closed) return false;
  const o = mins(s.o), c = mins(s.c); if (o == null || c == null) return false;
  const bs = mins(s.bs), be = mins(s.be); const inBreak = bs != null && be != null && m >= bs && m < be;
  if (c > o) return !prev && m >= o && m < c && !inBreak;
  return prev ? m < c : m >= o; // closes after midnight
}
export function isOpenNow(r: any, now: Date = new Date()): boolean {
  if (!r?.is_open) return false;
  if (r.paused_until && new Date(r.paused_until) > now) return false;
  if (!r.auto_hours || !r.hours) return true;
  const { day, date, min } = istParts(now);
  if ((r.closed_dates || []).includes(date)) return false;
  const prevDay = DAYS[(DAYS.indexOf(day) + 6) % 7];
  return within(r.hours[day], min, false) || within(r.hours[prevDay], min, true);
}
export function closedReason(r: any, now: Date = new Date()): string {
  if (!r?.is_open) return "off";
  if (r.paused_until && new Date(r.paused_until) > now) return "paused";
  if (r.auto_hours && r.hours) { const { date } = istParts(now); if ((r.closed_dates || []).includes(date)) return "holiday"; if (!isOpenNow(r, now)) return "hours"; }
  return "";
}

/** One rule for "why is this vendor (not) on the public page". Used by the admin list and the public pages. */
export function publicStatus(r: any, today: string, now: Date = new Date()): { visible: boolean; open: boolean; reason: string; mapReady: boolean } {
  const lat = Number(r?.lat), lng = Number(r?.lng);
  const mapReady = Number.isFinite(lat) && Number.isFinite(lng) && !!r?.lat && !!r?.lng && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  if (r?.status !== "approved") return { visible: false, open: false, reason: "Not approved", mapReady };
  const live = (r.trial_until && r.trial_until >= today) || (r.listing_paid_until && r.listing_paid_until >= today);
  if (!live) return { visible: false, open: false, reason: "Free trial / listing period has ended (renew or extend trial)", mapReady };
  const why = closedReason(r, now);
  const reason = why === "off" ? "Switched to Closed" : why === "paused" ? "Temporarily paused" : why === "holiday" ? "Marked closed today (holiday)" : why === "hours" ? "Outside the opening hours it saved" : "";
  return { visible: true, open: !why, reason, mapReady };
}
