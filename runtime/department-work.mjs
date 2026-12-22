import { runCompanyRequest } from "./company-workforce.mjs";

// Business work templates. Actual evidence is supplied by the shared runtime.
export const departmentWork = Object.freeze({
  "rd-marketing": "Review campaign performance and identify the strongest and weakest campaigns. Cite dated metrics and recommend next steps.",
  "rd-creative": "Prepare original design concepts using approved product and brand records. Describe visual direction and missing assets.",
  "rd-operations": "Summarize pending operational tasks and fulfillment delays. Identify bottlenecks and propose priorities.",
  "rd-sales": "Review order trends and cancellations. Identify sales opportunities supported by available order records.",
  "rd-finance": "Summarize verified revenue and expenses by currency. Explain missing cost data before estimating profit.",
  "rd-inventory": "Review variant availability and reserved quantities. Identify low stock using recorded thresholds.",
  "rd-shipping": "Summarize fulfillment status and delays using verified shipping records. Identify orders needing follow-up.",
  "rd-pricing": "Compare recorded prices and verified costs. Draft margin-based recommendations and flag missing cost data.",
  "rd-packaging": "Review recorded packaging expenses and brand requirements. Prepare cost and quality recommendations.",
  "rd-customer-care": "Prepare responses to recorded customer concerns using available order and shipping facts. Flag missing information.",
  "rd-analytics": "Compare available product and campaign performance with dates and sources. State data limitations.",
  "rd-growth": "Identify growth opportunities supported by available company records. Separate evidence from hypotheses.",
  "rd-video-editor": "Prepare an editing plan for available approved clips, including timing, captions and handoff requirements. Do not claim a render exists.",
  "rd-fashion-product-researcher": "Review available product research and propose collection opportunities. Include source dates and identify missing research.",
  "rd-social-media-manager": "Draft a platform content calendar from approved product facts and available campaign results. Do not publish.",
  "rd-seo-website-growth": "Draft product SEO improvements from verified product information. Identify missing search performance data.",
  "rd-influencer-affiliate": "Review available campaign and partner information. Draft collaboration ideas and flag missing commission data.",
  "rd-supplier-sourcing": "Compare available supplier records for cost, capacity and reliability. Flag unverified claims.",
  "rd-quality-control": "Review recorded product specifications and quality complaints. Distinguish documented evidence from unverified physical inspection.",
  "rd-technology-qa": "Summarize available website reliability and performance observations. Draft non-security functional QA recommendations.",
  "rd-ai-video-generation": "Prepare a scene plan using verified product references. Record missing assets and generation requirements. Do not claim footage exists."
});

export function listDepartmentWork() {
  return Object.entries(departmentWork).map(([slug, objective]) => ({ slug, objective }));
}

// The caller selects the departments. No model is called without an explicit opt-in.
// The shared runtime records tasks and messages for each invocation.
export async function runDepartmentBatch({ db, ai, model, slugs, allowModelUsage = false, execute = runCompanyRequest }) {
  if (!allowModelUsage) throw new Error("Model usage must be explicitly enabled");
  if (!Array.isArray(slugs) || !slugs.length || new Set(slugs).size !== slugs.length ||
      slugs.some(slug => !Object.hasOwn(departmentWork, slug)))
    throw new Error("Select unique known department slugs");
  const results = [];
  for (const slug of slugs) {
    try {
      const result = await execute({ db, ai, model, employeeSlug: slug, message: departmentWork[slug] });
      results.push({ slug, status: result.status || "responded", answer: result.answer, refs: result.refs || [] });
    } catch (error) {
      results.push({ slug, status: "failed", error: String(error.message || error) });
    }
  }
  return results;
}
