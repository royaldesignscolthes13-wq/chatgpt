// Business views accept records from the application host when it is available.
const views = { tasks: "Tasks", reports: "Reports", approvals: "Approvals", creative: "Creative Studio", video: "Video Studio" };
const root = document.querySelector("#business-workspace");
const panel = root?.querySelector("#business-panel");
let current = "tasks";
let requestNumber = 0;
const errors = {};
const records = { tasks: null, reports: null, approvals: null, creative: null, video: null };
function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value == null ? "" : String(value);
  return node;
}
function render() {
  if (!panel) return;
  panel.replaceChildren();
  panel.setAttribute("aria-label", views[current]);
  const rows = records[current];
  if (rows === null) {
    panel.append(element("p", errors[current] || "Loading business records…"));
  } else if (!rows.length) {
    panel.append(element("p", "No " + current + " recorded."));
  } else {
    for (const row of rows) {
      const card = element("article", "");
      card.className = "business-record";
      card.append(element("h3", row.title || row.summary || row.report_date || row.week_start || row.report_month || row.id));
      if (row.status) card.append(element("p", "Status: " + row.status));
      if (row.priority) card.append(element("p", "Priority: " + row.priority));
      if (row.description) card.append(element("p", row.description));
      if (row.report) card.append(element("pre", JSON.stringify(row.report, null, 2)));
      if (row.category) card.append(element("p", row.category));
      if (row.content) card.append(element("pre", JSON.stringify(row.content, null, 2)));
      if (row.studio_review) {
        card.append(element("p", "Studio review: " + row.studio_review.review_kind));
        card.append(element("pre", JSON.stringify(row.studio_review.snapshot, null, 2)));
        card.append(element("p", "Review reference: " + row.studio_review.snapshot_hash));
      }
      panel.append(card);
    }
  }
  root.querySelectorAll("[data-view]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === current)));
}
export function setBusinessRecords(kind, rows) {
  if (!(kind in records) || !Array.isArray(rows)) throw new Error("Invalid business view data");
  records[kind] = rows;
  render();
}
async function loadView(kind) {
  const request = ++requestNumber;
  try {
    const endpoint = ["creative", "video"].includes(kind) ? "studio?kind=" + kind : kind;
    const response = await fetch("./api/business/" + endpoint, { cache: "no-store" });
    if (!response.ok) throw new Error("Unavailable");
    const data = await response.json();
    if (!Array.isArray(data.records)) throw new Error("Unexpected response");
    records[kind] = data.records;
    delete errors[kind];
  } catch {
    errors[kind] = "Business backend is unavailable. Connect the application host to load records.";
  }
  if (request === requestNumber) render();
}
if (root) {
  root.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => { current = button.dataset.view; render(); loadView(current); });
  });
  render();
  loadView(current);
}
