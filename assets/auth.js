import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "./supabase-config.js";

const SESSION_KEY = "rd-cloth-owner-session";
const headers = { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" };

export function readSession() {
  try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null"); }
  catch { return null; }
}

function saveSession(session) {
  const expires_at = session.expires_at || Math.floor(Date.now() / 1000) + (session.expires_in || 3600);
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...session, expires_at }));
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY);
}

async function authRequest(path, body, accessToken) {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: { ...headers, ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.msg || payload.message || payload.error_description || "Authentication failed.");
  return payload;
}

export async function signIn(email, password) {
  const session = await authRequest("token?grant_type=password", { email, password });
  if (session.user?.app_metadata?.role !== "owner") {
    try { await authRequest("logout", {}, session.access_token); } catch {}
    throw new Error("Login worked, but this account does not have RD owner access yet.");
  }
  saveSession(session);
  return session;
}

export async function getOwnerSession() {
  let session = readSession();
  if (!session?.access_token || !session?.refresh_token) return null;
  if (Date.now() >= (session.expires_at || 0) * 1000 - 30_000) {
    try {
      session = await authRequest("token?grant_type=refresh_token", { refresh_token: session.refresh_token });
      saveSession(session);
    } catch { clearSession(); return null; }
  }
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
    if (!response.ok) { clearSession(); return null; }
    const user = await response.json();
    if (user.app_metadata?.role !== "owner") { clearSession(); return null; }
    return { session, user };
  } catch { return null; }
}

export async function signOut() {
  const session = readSession();
  try {
    if (session?.access_token) await authRequest("logout", {}, session.access_token);
  } finally { clearSession(); }
}
