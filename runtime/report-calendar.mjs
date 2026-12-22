// Calendar planning for scheduled business reports. Dates use the configured business timezone.
function dateAdd(date, days) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
function localParts(now, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(now).map(p => [p.type, p.value]));
  return { date: parts.year + "-" + parts.month + "-" + parts.day, time: parts.hour + ":" + parts.minute };
}
export function dueReports({ now = new Date(), timeZone = "Asia/Kolkata", time = "09:00", daily = true, weekly = true, monthly = true, ignoreTime = false } = {}) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Use HH:mm for report time");
  const local = localParts(now, timeZone);
  if (!ignoreTime && local.time < time) return [];
  const today = local.date;
  const day = new Date(today + "T12:00:00Z").getUTCDay();
  const jobs = [];
  function add(kind, start, end) {
    jobs.push({ kind, start, end, deduplicationKey: ["report", kind, start].join(":") });
  }
  if (daily) add("daily", dateAdd(today, -1), today);
  if (weekly && day === 1) add("weekly", dateAdd(today, -7), today);
  if (monthly && today.endsWith("-01")) {
    const previousDay = dateAdd(today, -1);
    add("monthly", previousDay.slice(0, 7) + "-01", today);
  }
  return jobs;
}
// The caller supplies a persistent enqueue operation that deduplicates by key.
export async function enqueueDueReports(settings, enqueue) {
  if (typeof enqueue !== "function") throw new Error("Persistent enqueue is required");
  const results = [];
  for (const job of dueReports(settings)) results.push(await enqueue(job));
  return results;
}
