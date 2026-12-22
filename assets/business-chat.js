const root = document.querySelector("#business-chat");
if (root) {
  const employee = root.querySelector("select");
  const form = root.querySelector("form");
  const input = root.querySelector("textarea");
  const output = root.querySelector("[aria-live]");
  const send = form.querySelector("button");
  const conversations = new Map();
  const add = (label, text) => {
    const p = document.createElement("p");
    p.textContent = label + ": " + text;
    output.append(p);
  };
  fetch("./api/business/employees", { cache: "no-store" }).then(async response => {
    if (!response.ok) throw new Error();
    const { records } = await response.json();
    if (!Array.isArray(records)) throw new Error();
    employee.replaceChildren();
    records.sort((a,b) => (a.slug === "rd-head" ? -1 : b.slug === "rd-head" ? 1 : a.name.localeCompare(b.name)));
    for (const row of records) {
      const option = document.createElement("option");
      option.value = row.slug;
      option.textContent = row.name;
      employee.append(option);
    }
    send.disabled = !records.length;
  }).catch(() => add("Workspace", "Employee connection is unavailable."));
  employee.addEventListener("change", () => output.replaceChildren());
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const message = input.value.trim();
    const slug = employee.value;
    if (!message || !slug) return;
    send.disabled = true;
    employee.disabled = true;
    add("Founder", message);
    try {
      const response = await fetch("./api/business/request", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, employeeSlug: slug, conversationId: conversations.get(slug) })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Request failed");
      if (result.conversationId) conversations.set(slug, result.conversationId);
      add(result.employee || slug, result.answer);
      input.value = "";
    } catch (error) { add("Status", error.message || "Request unavailable"); }
    finally { send.disabled = false; employee.disabled = false; }
  });
}
