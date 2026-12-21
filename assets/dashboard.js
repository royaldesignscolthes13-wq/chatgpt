import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";
import { clearSession, getOwnerSession, signOut } from "./auth.js";

const container = document.querySelector("#employee-list");
const account = document.querySelector("#account-email");
const message = document.querySelector("#dashboard-message");
const logoutButton = document.querySelector("#logout-button");

function cell(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

async function loadDashboard() {
  const auth = await getOwnerSession();
  if (!auth) {
    location.replace("./?error=unauthorized");
    return;
  }
  account.textContent = auth.user.email || "RD owner";
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/employee_profiles?select=name,department,title,status&order=name.asc`,
    { headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${auth.session.access_token}` }, cache: "no-store" }
  );
  if (!response.ok) {
    message.textContent = response.status === 403
      ? "Signed in, but database access was denied. Check the owner role on this Auth account."
      : "Employee profiles could not be loaded.";
    return;
  }
  const employees = await response.json();
  container.replaceChildren();
  employees.forEach((employee) => {
    const card = document.createElement("article");
    card.className = "employee-card";
    card.append(
      cell("p", employee.department, "eyebrow"),
      cell("h2", employee.name),
      cell("p", employee.title, "role"),
      cell("span", employee.status.replaceAll("_", " "), `status status-${employee.status}`)
    );
    container.append(card);
  });
  message.textContent = `${employees.length} employee profiles loaded from Supabase. Offline means no business runtime is running yet.`;
}

logoutButton.addEventListener("click", async () => {
  logoutButton.disabled = true;
  try { await signOut(); } finally { clearSession(); location.replace("./"); }
});

loadDashboard().catch(() => { message.textContent = "Dashboard could not be loaded."; });
