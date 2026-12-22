import { enqueueDueReports } from "./report-calendar.mjs";
import { generatePeriodReports } from "./company-workforce.mjs";

function checked(result) {
  if (result.error) throw new Error(result.error.message || "Business event request failed");
  return result.data;
}
export function businessEventQueue(db) {
  return {
    async enqueue(job) {
      const row = { event_type: "REPORT_PERIOD", priority: "medium", status: "pending",
        deduplication_key: job.deduplicationKey, payload: { kind: job.kind, start: job.start, end: job.end },
        available_at: new Date().toISOString() };
      return checked(await db.from("business_events").upsert(row, {
        onConflict: "deduplication_key", ignoreDuplicates: true
      }).select("id,status,deduplication_key").maybeSingle());
    },
    async claim(now = new Date(), leaseMs = 3600000) {
      const stamp = now.toISOString();
      const candidates = checked(await db.from("business_events").select("id,payload,attempts,priority")
        .eq("event_type", "REPORT_PERIOD").eq("status", "pending").lte("available_at", stamp)
        .order("created_at", { ascending: true }).limit(100)) || [];
      const rank = { critical: 0, high: 1, medium: 2, low: 3 };
      candidates.sort((a,b) => rank[a.priority] - rank[b.priority]);
      for (const row of candidates) {
        const claim = checked(await db.from("business_events").update({
          status: "processing", attempts: row.attempts + 1, available_at: new Date(now.getTime() + leaseMs).toISOString()
        }).eq("id", row.id).eq("status", "pending").eq("attempts", row.attempts).select("id,payload,attempts").maybeSingle());
        if (claim) return claim;
      }
      return null;
    },
    async finish(job, status, result) {
      return checked(await db.from("business_events").update({ status, source_refs: result })
        .eq("id", job.id).eq("status", "processing").eq("attempts", job.attempts).select("id,status").maybeSingle());
    },
    async markExpired(now = new Date()) {
      // A timed-out model request may have completed upstream. Flag it for review.
      return checked(await db.from("business_events").update({ status: "failed",
        source_refs: [{ note: "Lease expired. Review prior execution before retrying." }] })
        .eq("event_type", "REPORT_PERIOD").eq("status", "processing")
        .lt("available_at", now.toISOString()).select("id")) || [];
    }
  };
}
export async function scheduleReports({ db, settings = {} }) {
  const queue = businessEventQueue(db);
  return enqueueDueReports(settings, job => queue.enqueue(job));
}
export async function processReportJob({ db, ai, model, allowModelUsage = false, generate = generatePeriodReports }) {
  if (!allowModelUsage) throw new Error("Explicit model usage authorization is required");
  const queue = businessEventQueue(db);
  await queue.markExpired();
  const job = await queue.claim();
  if (!job) return null;
  try {
    const { kind, start, end } = job.payload;
    const reports = await generate({ db, ai, model, kind, start, end });
    await queue.finish(job, "delivered", [{ report_count: reports.length }]);
    return { id: job.id, status: "delivered", reportCount: reports.length };
  } catch (error) {
    await queue.finish(job, "failed", [{ error: String(error.message || error).slice(0, 500) }]);
    return { id: job.id, status: "failed", error: String(error.message || error) };
  }
}
