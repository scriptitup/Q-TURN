import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.QTURN_CONFIG;
const $ = (id) => document.getElementById(id);
const apiBase = config?.apiBaseUrl?.replace(/\/$/, "");
const supabase = config?.supabaseAnonKey && !config.supabaseAnonKey.includes("PASTE_")
  ? createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;

let authMode = "signin";
let activeQueueId = localStorage.getItem("qturn_queue_id") || "";
let adminQueue = null;
let refreshTimer = null;

function showView(id) {
  document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === id));
  if (id === "student-view" || id === "organizer-view") requireUser(id);
}

function toast(message, error = false) {
  const el = $("toast"); el.textContent = message; el.style.background = error ? "#a34d35" : "var(--forest)"; el.classList.add("show");
  window.clearTimeout(toast.timer); toast.timer = window.setTimeout(() => el.classList.remove("show"), 3600);
}

function message(id, text, isError = true) { const el = $(id); el.textContent = text; el.style.color = isError ? "#b05235" : "#39715d"; }

async function getSession() { return supabase ? (await supabase.auth.getSession()).data.session : null; }

async function api(path, options = {}) {
  if (!apiBase) throw new Error("API URL is missing from frontend/config.js");
  const session = await getSession();
  const headers = { "content-type": "application/json", ...(options.headers || {}) };
  if (session?.access_token) headers.authorization = `Bearer ${session.access_token}`;
  const response = await fetch(`${apiBase}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || `Request failed (${response.status})`);
  return data;
}

async function requireUser(targetView) {
  if (!supabase) { showView("auth-view"); message("auth-message", "Create frontend/config.js with your Supabase anon key first."); return false; }
  const session = await getSession();
  if (!session) { showView("auth-view"); return false; }
  return true;
}

function renderSession(session) {
  $("session-email").textContent = session?.user?.email || "";
  $("logout-btn").classList.toggle("hidden", !session);
}

async function handleAuth(event) {
  event.preventDefault();
  if (!supabase) { message("auth-message", "Copy config.example.js to config.js and add the Supabase anon key."); return; }
  const email = $("auth-email").value.trim(); const password = $("auth-password").value;
  $("auth-submit").disabled = true; message("auth-message", "", false);
  try {
    const result = authMode === "signin"
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password });
    if (result.error) throw result.error;
    if (authMode === "signup" && !result.data.session) { message("auth-message", "Account created. Check your email, then sign in.", false); return; }
    renderSession(result.data.session); showView("student-view"); toast("Signed in");
  } catch (error) { message("auth-message", error.message); }
  finally { $("auth-submit").disabled = false; }
}

function toggleAuthMode() {
  authMode = authMode === "signin" ? "signup" : "signin";
  $("auth-title").textContent = authMode === "signin" ? "Sign in to continue" : "Create your account";
  $("auth-submit").textContent = authMode === "signin" ? "Sign in" : "Create account";
  $("auth-switch").textContent = authMode === "signin" ? "New here? Create an account" : "Already have an account? Sign in";
  $("auth-password").autocomplete = authMode === "signin" ? "current-password" : "new-password";
  message("auth-message", "", false);
}

async function handleJoin(event) {
  event.preventDefault();
  if (!(await requireUser("student-view"))) return;
  const queueId = $("queue-id-input").value.trim(); if (!queueId) return;
  try { await api(`/queues/${encodeURIComponent(queueId)}/join`, { method: "POST" }); activeQueueId = queueId; localStorage.setItem("qturn_queue_id", queueId); await refreshStudent(); toast("You are in the queue"); }
  catch (error) { message("join-message", error.message); }
}

function statusMarkup(data) {
  const { queue, entry, offer } = data;
  const action = offer?.status === "pending" ? `<div class="offer-actions"><button class="primary-button" data-offer-action="approve" data-offer-id="${offer.id}">Approve slot</button><button class="quiet-button" data-offer-action="decline" data-offer-id="${offer.id}">Decline</button></div>` : "";
  const offerText = offer?.status === "pending" ? `Respond before ${new Date(offer.expires_at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.` : offer ? `Latest offer: ${offer.status}.` : "Waiting for the fee office to call you.";
  return `<div class="status-card-head"><div><p class="panel-label">${queue.name}</p><h3>You are number <strong>${entry.queue_number}</strong></h3></div><span class="entry-state">${entry.status}</span></div><div class="status-line"><span class="live-dot"></span>${offerText}</div>${action}<button class="text-button" data-cancel-entry="${queue.id}" ${entry.status !== "waiting" ? "disabled" : ""}>Leave queue</button>`;
}

async function refreshStudent() {
  if (!activeQueueId || !(await getSession())) return;
  try { const data = await api(`/queues/${encodeURIComponent(activeQueueId)}/status`); $("student-status-card").className = "panel status-panel"; $("student-status-card").innerHTML = statusMarkup(data); }
  catch (error) { if (!error.message.includes("No queue entry")) message("join-message", error.message); }
}

async function handleStudentAction(event) {
  const button = event.target.closest("[data-offer-action]");
  if (button) { try { await api(`/offers/${button.dataset.offerId}/${button.dataset.offerAction}`, { method: "POST" }); await refreshStudent(); toast(button.dataset.offerAction === "approve" ? "Slot approved" : "Offer declined"); } catch (error) { toast(error.message, true); } return; }
  const cancel = event.target.closest("[data-cancel-entry]");
  if (cancel) { try { await api(`/queues/${cancel.dataset.cancelEntry}/cancel`, { method: "POST" }); await refreshStudent(); toast("You left the queue"); } catch (error) { toast(error.message, true); } }
}

async function handleCreateQueue(event) {
  event.preventDefault(); if (!(await requireUser("organizer-view"))) return;
  try {
    const org = await api("/organizations", { method: "POST", body: JSON.stringify({ name: $("org-name").value.trim() }) });
    const queue = await api("/queues", { method: "POST", body: JSON.stringify({ organization_id: org.organization.id, name: $("queue-name").value.trim(), service_name: $("service-name").value.trim(), slot_minutes: Number($("slot-minutes").value) }) });
    adminQueue = queue.queue; $("admin-queue-name").textContent = adminQueue.name; $("admin-open-btn").disabled = false; $("offer-next-btn").disabled = false; $("reset-btn").disabled = false; await openAdminQueue(); toast("Queue created");
  } catch (error) { message("organizer-message", error.message); }
}

async function openAdminQueue() { if (!adminQueue) return; try { await api(`/queues/${adminQueue.id}`, { method: "PATCH", body: JSON.stringify({ status: "open" }) }); await refreshAdmin(); } catch (error) { message("organizer-message", error.message); } }
async function refreshAdmin() { if (!adminQueue) return; try { const data = await api(`/queues/${adminQueue.id}/entries`); const counts = Object.fromEntries((data.counts || []).map((item) => [item.status, item.count])); $("admin-stats").innerHTML = `<div><strong>${counts.waiting || 0}</strong><span>Waiting</span></div><div><strong>${counts.offered || 0}</strong><span>Offered</span></div><div><strong>${counts.booked || 0}</strong><span>Booked</span></div>`; $("entries-list").innerHTML = data.entries?.length ? data.entries.map((entry) => `<div class="entry-row"><span><strong>#${entry.queue_number}</strong> <small>${entry.user_id.slice(0, 8)}…</small></span><span class="entry-state">${entry.status}</span></div>`).join("") : `<p class="muted">No students have joined yet.</p>`; } catch (error) { message("organizer-message", error.message); } }
async function offerNext() { try { await api(`/queues/${adminQueue.id}/offer-next`, { method: "POST" }); await refreshAdmin(); toast("Next student has been called"); } catch (error) { toast(error.message, true); } }
async function resetQueue() { if (!adminQueue || !window.confirm("Reset this demo queue?")) return; try { await api(`/queues/${adminQueue.id}/demo-reset`, { method: "POST" }); await refreshAdmin(); toast("Demo queue reset"); } catch (error) { toast(error.message, true); } }

document.querySelectorAll("[data-view]").forEach((button) => button.addEventListener("click", async () => { const target = button.dataset.view; if (target === "student-view" || target === "organizer-view") { if (!(await requireUser(target))) return; } showView(target); }));
$("auth-form").addEventListener("submit", handleAuth); $("auth-switch").addEventListener("click", toggleAuthMode); $("join-form").addEventListener("submit", handleJoin); $("student-status-card").addEventListener("click", handleStudentAction); $("queue-form").addEventListener("submit", handleCreateQueue); $("admin-open-btn").addEventListener("click", openAdminQueue); $("offer-next-btn").addEventListener("click", offerNext); $("reset-btn").addEventListener("click", resetQueue);
$("logout-btn").addEventListener("click", async () => { if (supabase) await supabase.auth.signOut(); renderSession(null); showView("home-view"); toast("Signed out"); });

if (supabase) { supabase.auth.onAuthStateChange((_event, session) => { renderSession(session); }); const session = await getSession(); renderSession(session); if (session && activeQueueId) { showView("student-view"); refreshStudent(); } }
window.setInterval(() => { if ($("student-view").classList.contains("active")) refreshStudent(); if ($("organizer-view").classList.contains("active")) refreshAdmin(); }, 15000);
