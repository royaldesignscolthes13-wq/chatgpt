import { signIn } from "./auth.js";

const form = document.querySelector("#login-form");
const button = document.querySelector("#login-button");
const message = document.querySelector("#login-message");
const params = new URLSearchParams(location.search);

if (params.has("error")) {
  message.textContent = params.get("error") === "unauthorized"
    ? "Please sign in with the RD owner account."
    : "This account is not provisioned for RD owner access yet.";
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  button.disabled = true;
  message.textContent = "Signing in…";
  const data = new FormData(form);
  try {
    await signIn(String(data.get("email") || "").trim(), String(data.get("password") || ""));
    location.replace("./dashboard.html");
  } catch (error) {
    message.textContent = error instanceof Error ? error.message : "Sign-in failed.";
    button.disabled = false;
  }
});
