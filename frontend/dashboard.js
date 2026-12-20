/* Q-Turn organizer dashboard: existing visual design backed by the Worker API. */
const THEME_KEY = "qturn-theme";
const root = document.documentElement;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>\"]/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", "\"":"&quot;" }[c]));
const savedTheme = () => { try { const t = localStorage.getItem(THEME_KEY); return t === "light" || t === "dark" ? t : null; } catch { return null; } };
const currentTheme = () => savedTheme() || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
function applyTheme(theme) { root.setAttribute("data-theme", theme); document.querySelectorAll(".theme button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.theme === theme))); }
function chooseTheme(theme) { try { localStorage.setItem(THEME_KEY, theme); } catch {} applyTheme(theme); }
function fmt(n) { return Number(n || 0).toLocaleString("en-IN"); }
function setStatus(text, kind = "") { const el = document.getElementById("dashboard-status"); if (el) { el.textContent = text; el.className = `dashboard-status ${kind}`; } }
function queueId() { return localStorage.getItem("qturn-admin-queue-id"); }
function saveQueue(id) { localStorage.setItem("qturn-admin-queue-id", id); }
function syncNavigation() {
  const active = location.hash === "#queues" ? "queues" : "dashboard";
  document.querySelectorAll(".menu a[data-nav]").forEach((link) => {
    if (link.dataset.nav === active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

async function requireSession() {
  try { const session = await QTURN_API.session(); if (!session) location.href = "login.html?next=dashboard.html"; return session; }
  catch { location.href = "login.html?next=dashboard.html"; }
}

async function loadQueue() {
  let id = queueId();
  if (!id) {
    try {
      const mine = await QTURN_API.request("/queues/mine");
      id = mine.queues?.[0]?.id;
      if (id) saveQueue(id);
    } catch (error) { setStatus(error.message, "bad"); }
  }
  if (!id) { renderEntries(null); return; }
  try {
    const data = await QTURN_API.request(`/queues/${encodeURIComponent(id)}/entries`);
    renderEntries(data);
  } catch (error) { setStatus(error.message, "bad"); renderEntries(null); }
}

async function loadStudentStatus() {
  const id = localStorage.getItem("qturn-student-queue-id");
  if (!id) return;
  try {
    const data = await QTURN_API.request(`/queues/${encodeURIComponent(id)}/status`);
    const { queue, entry } = data;
    $("student-status").hidden = false;
    $("student-status-name").textContent = `${queue.name} · ${queue.service_name}`;
    $("student-token").textContent = `#${entry.queue_number}`;
    $("student-state").textContent = entry.status === "booked" ? "Your turn" : "Waiting";
    $("student-waiting").textContent = fmt(queue.waiting_count);
    $("student-status-message").textContent = entry.status === "booked" ? "The host has called you." : "The host will call the next person from the dashboard.";
  } catch (error) {
    if (/not found/i.test(error.message || "")) localStorage.removeItem("qturn-student-queue-id");
  }
}

function renderEntries(data) {
  const entries = data?.entries || [];
  const counts = Object.fromEntries((data?.counts || []).map((x) => [x.status, x.count]));
  $("s-total").textContent = fmt(entries.length); $("s-wait").textContent = fmt(counts.waiting); $("s-offers").textContent = fmt(counts.offered); $("s-appr").textContent = fmt(counts.booked);
  const body = $("rows");
  if (!data) { body.innerHTML = '<tr><td colspan="4" class="empty">No queue yet. Select New queue to create one.</td></tr>'; return; }
  const q = data.queue;
  const heading = document.querySelector("#queues h2"); if (heading) heading.textContent = `${q.name} · ${q.service_name}`;
  $("share-panel")?.removeAttribute("hidden");
  $("queue-share-id").textContent = q.id;
  $("student-join-link").href = `join.html?queue=${encodeURIComponent(q.id)}`;
  $("open-queue").hidden = q.status === "open";
  $("call-next").disabled = !entries.some((entry) => entry.status === "waiting") || entries.some((entry) => entry.status === "offered");
  body.innerHTML = entries.length ? entries.map((entry) => {
    const actions = entry.status === "waiting"
      ? `<button class="btn ghost" type="button" data-call="${entry.id}">Call</button>`
      : entry.status === "offered" && entry.latest_offer_id
        ? `<button class="btn ghost" type="button" data-approve="${entry.latest_offer_id}">Approve</button><button class="btn danger" type="button" data-decline="${entry.latest_offer_id}">Decline</button>`
        : "";
    return `<tr><td>#${entry.queue_number}</td><td class="num"><span class="pill ${entry.status === "offered" ? "paused" : ""}">${esc(entry.status)}</span></td><td>${esc(entry.user_id.slice(0, 8))}…</td><td class="num">${actions}</td></tr>`;
  }).join("") : '<tr><td colspan="4" class="empty">No students have joined this queue yet.</td></tr>';
}

async function createQueue() {
  const dialog = $("queue-dialog");
  if (!dialog) return;
  dialog.showModal();
  const result = await new Promise(resolve => {
    const form = $("queue-form");
    const done = event => { form.removeEventListener("close", done); resolve(dialog.returnValue); };
    dialog.addEventListener("close", done, { once: true });
    form.addEventListener("submit", event => {
      if (!$("queue-name-input").value.trim() || !$("service-name-input").value.trim()) { event.preventDefault(); }
    }, { once: true });
  });
  if (result !== "default") return;
  const name = $("queue-name-input").value.trim();
  const service = $("service-name-input").value.trim();
  const slotMinutes = Number($("slot-minutes-input").value);
  try {
    const org = await QTURN_API.request("/organizations", { method: "POST", body: JSON.stringify({ name: "College Fee Office" }) });
    const created = await QTURN_API.request("/queues", { method: "POST", body: JSON.stringify({ organization_id: org.organization.id, name, service_name: service, slot_minutes: slotMinutes, status: "open" }) });
    saveQueue(created.queue.id); setStatus("Queue created and open. Share the queue ID below.", "ok"); await loadQueue();
  } catch (error) { setStatus(error.message, "bad"); }
}

async function callStudent(entryId) {
  try { await QTURN_API.request(`/queues/${queueId()}/offer-next`, { method: "POST" }); setStatus("Next student called", "ok"); await loadQueue(); }
  catch (error) { setStatus(error.message, "bad"); }
}

document.addEventListener("DOMContentLoaded", async () => {
  syncNavigation();
  window.addEventListener("hashchange", syncNavigation);
  applyTheme(currentTheme());
  document.querySelector(".theme")?.addEventListener("click", (event) => { const button = event.target.closest("button[data-theme]"); if (button) chooseTheme(button.dataset.theme); });
  $("range")?.addEventListener("change", loadQueue);
  $("new-queue")?.addEventListener("click", createQueue);
  $("call-next")?.addEventListener("click", () => callStudent());
  $("open-queue")?.addEventListener("click", async () => {
    try { await QTURN_API.request(`/queues/${encodeURIComponent(queueId())}`, { method: "PATCH", body: JSON.stringify({ status: "open" }) }); setStatus("Queue is open", "ok"); await loadQueue(); }
    catch (error) { setStatus(error.message, "bad"); }
  });
  $("delete-queue")?.addEventListener("click", async () => {
    const id = queueId();
    if (!id || !confirm("Delete this queue and all of its entries? This cannot be undone.")) return;
    try {
      await QTURN_API.request(`/queues/${encodeURIComponent(id)}`, { method: "DELETE" });
      localStorage.removeItem("qturn-admin-queue-id");
      $("share-panel").hidden = true;
      setStatus("Queue deleted", "ok");
      renderEntries(null);
    } catch (error) { setStatus(error.message, "bad"); }
  });
  $("copy-queue-id")?.addEventListener("click", async () => {
    const id = queueId();
    if (!id) return;
    try { await navigator.clipboard.writeText(id); setStatus("Queue ID copied", "ok"); }
    catch { setStatus("Copy failed. Select the queue ID manually.", "bad"); }
  });
  $("rows")?.addEventListener("click", (event) => { const button = event.target.closest("[data-call]"); if (button) callStudent(button.dataset.call); });
  $("rows")?.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-approve], [data-decline]");
    if (!button) return;
    const action = button.dataset.approve ? "approve" : "decline";
    try { await QTURN_API.request(`/offers/${button.dataset.approve || button.dataset.decline}/${action}`, { method: "POST" }); setStatus(`User ${action}d`, "ok"); await loadQueue(); }
    catch (error) { setStatus(error.message, "bad"); }
  });
  await requireSession(); if (await QTURN_API.session()) { await loadQueue(); await loadStudentStatus(); }
});
