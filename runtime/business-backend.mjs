import { studioReviewAsset } from "./studio-review.mjs";
import { runCompanyRequest } from "./company-workforce.mjs";
import { runDepartmentBatch, listDepartmentWork } from "./department-work.mjs";
import { scheduleReports, processReportJob } from "./report-worker.mjs";

// Business operations facade for a future application host. Supply initialized clients.
export function createBusinessBackend({ db, ai, model, assetStore }) {
  if (!db) throw new Error("Database client required");
  function checked(result) {
    if (result.error) throw new Error(result.error.message || "Business data request failed");
    return result.data;
  }
  return {
    async employees() {
      return checked(await db.from("employee_profiles")
        .select("id,employee_code,slug,name,title,department,mission,reports_to").order("employee_code"));
    },
    async tasks(limit = 50) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("Limit must be 1 to 100");
      return checked(await db.from("employee_tasks").select("id,employee_id,title,status,priority,created_at,updated_at")
        .order("created_at", { ascending: false }).limit(limit));
    },
    async reports(kind = "daily", limit = 30) {
      const table = { daily: "daily_reports", weekly: "weekly_reports", monthly: "monthly_reports" }[kind];
      const date = { daily: "report_date", weekly: "week_start", monthly: "report_month" }[kind];
      if (!table || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("Invalid report selection");
      return checked(await db.from(table).select("*").order(date, { ascending: false }).limit(limit));
    },
    async studioAsset(requestId, index = 0) {
      return studioReviewAsset({ db, store: assetStore, requestId, index });
    },
    async studio(kind, limit = 50) {
      const categories = { creative: ["creative_asset", "product_truth_draft", "approved_product"], video: ["video_project", "video_script"] }[kind];
      if (!categories || !Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("Invalid studio selection");
      return checked(await db.from("company_memory").select("id,category,title,content,created_at")
        .in("category", categories).order("created_at", { ascending: false }).limit(limit));
    },
    async approvals(limit = 30) {
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("Limit must be 1 to 100");
      const rows = checked(await db.from("approval_requests").select("id,action_type,summary,status,created_at,details,reviewed_at")
        .order("created_at", { ascending: false }).limit(limit));
      return rows.map(({ details, ...row }) => details?.kind === "studio_review" ? { ...row, studio_review: details } : row);
    },
    departmentTemplates: listDepartmentWork,
    async request({ message, employeeSlug, conversationId, allowModelUsage = false }) {
      if (!allowModelUsage || !ai) throw new Error("Model usage must be explicitly enabled");
      return runCompanyRequest({ db, ai, model, message, employeeSlug, conversationId });
    },
    async departmentBatch({ slugs, allowModelUsage = false }) {
      if (!ai) throw new Error("AI client required");
      return runDepartmentBatch({ db, ai, model, slugs, allowModelUsage });
    },
    async schedule(settings) { return scheduleReports({ db, settings }); },
    async workOnce(allowModelUsage = false) {
      if (!ai) throw new Error("AI client required");
      return processReportJob({ db, ai, model, allowModelUsage });
    }
  };
}
