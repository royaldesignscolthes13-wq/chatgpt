// Activity is derived from recorded tasks and reports, never a simulated heartbeat.
export function employeeActivity(employees, tasks, reports) {
  return employees.map(employee => {
    const own = tasks.filter(task => task.employee_id === employee.id)
      .sort((a,b) => String(b.updated_at || b.created_at || "").localeCompare(String(a.updated_at || a.created_at || "")));
    const daily = reports.filter(report => report.employee_id === employee.id)
      .sort((a,b) => String(b.report_date || "").localeCompare(String(a.report_date || "")));
    return { ...employee, tasks: own, lastTaskUpdate: own[0]?.updated_at || own[0]?.created_at || null,
      lastReportDate: daily[0]?.report_date || null };
  });
}
function node(tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  return el;
}
async function loadActivity() {
  const root = document.querySelector("#employee-activity");
  if (!root) return;
  const select = root.querySelector("select"), panel = root.querySelector("[aria-live]");
  const reload = root.querySelector("button");
  let rows = [];
  function render() {
    const row = rows.find(item => item.id === select.value);
    panel.replaceChildren();
    if (!row) { panel.append(node("p", "No employee activity available.")); return; }
    panel.append(node("h3", row.name),
      node("p", "Latest recorded task update: " + (row.lastTaskUpdate || "None in recent records")),
      node("p", "Latest daily report: " + (row.lastReportDate || "None in recent records")));
    if (!row.tasks.length) panel.append(node("p", "No tasks in recent records."));
    for (const task of row.tasks) {
      panel.append(node("p", (task.title || task.id) + " — " + (task.status || "unknown")));
    }
  }
  async function refresh() {
    reload.disabled = true;
    panel.replaceChildren(node("p", "Loading recorded activity…"));
    try {
      const results = await Promise.all(["employees", "tasks", "reports?kind=daily"].map(async path => {
        const response = await fetch("./api/business/" + path, { cache: "no-store" });
        if (!response.ok) throw new Error("Business backend unavailable");
        const data = await response.json();
        if (!Array.isArray(data.records)) throw new Error("Unexpected response");
        return data.records;
      }));
      const previous = select.value;
      rows = employeeActivity(...results);
      select.replaceChildren();
      for (const row of rows) {
        const option = node("option", row.name);
        option.value = row.id;
        select.append(option);
      }
      if (rows.some(row => row.id === previous)) select.value = previous;
      render();
    } catch {
      rows = [];
      select.replaceChildren();
      panel.replaceChildren(node("p", "Activity could not be loaded from the business backend."));
    } finally { reload.disabled = false; }
  }
  select.addEventListener("change", render);
  reload.addEventListener("click", refresh);
  await refresh();
}
if (typeof document !== "undefined") loadActivity();
