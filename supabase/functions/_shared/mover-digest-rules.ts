export const PARTNER_OUTREACH_PAUSED = true;
export const DEFERRED_OPPORTUNITY_TYPES = ["activity_zone_new_quote", "return_trip_opportunity"];
export function parisClock(now: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {timeZone:"Europe/Paris",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"}).formatToParts(now);
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? "";
  return {day:`${part("year")}-${part("month")}-${part("day")}`,hour:Number(part("hour"))};
}
export function reminderDue(sentTimes: string[], now: Date): boolean {
  // Première présentation + deux rappels maximum. L'historique antérieur compte aussi.
  if (sentTimes.length >= 3) return false;
  if (!sentTimes.length) return true;
  const last = Math.max(...sentTimes.map(t => new Date(t).getTime()));
  return Number.isFinite(last) && now.getTime() - last >= 48 * 3600_000;
}
export function digestAlreadySent(sentTimes: string[], now: Date): boolean {
  return sentTimes.some(t => parisClock(new Date(t)).day === parisClock(now).day);
}
export function coverageMatches(area: string[] | null, from: string, to: string): boolean {
  if (!area?.length) return true;
  const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  const cities = [norm(from), norm(to)].filter(Boolean);
  return area.some(a => norm(a) && cities.some(c => c.includes(norm(a)) || norm(a).includes(c)));
}
