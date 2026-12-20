(() => {
  const $ = (id) => document.getElementById(id);
  let offerId = null; let timer = null;
  const queueId = () => localStorage.getItem("qturn-student-queue-id") || localStorage.getItem("qturn-admin-queue-id");
  const showError = (text) => { $("error").hidden = !text; $("error").textContent = text || ""; };
  const countdown = (expires) => { clearInterval(timer); const update = () => { const seconds = Math.max(0, Math.floor((Date.parse(expires) - Date.now()) / 1000)); $("countdown").textContent = `${String(Math.floor(seconds / 60)).padStart(2,"0")}:${String(seconds % 60).padStart(2,"0")}`; if (!seconds) { clearInterval(timer); load(); } }; update(); timer = setInterval(update, 1000); };
  async function load() {
    try {
      const session = await QTURN_API.session(); if (!session) { location.href = "login.html?next=offers.html"; return; }
      const id = queueId(); if (!id) { $("offer-title").textContent = "No queue selected"; $("offer-sub").textContent = "Join a queue first, then your offers will appear here."; return; }
      const data = await QTURN_API.request(`/queues/${encodeURIComponent(id)}/status`); const { entry, offer, queue } = data;
      $("d-token").textContent = `#${entry.queue_number}`; $("d-date").textContent = new Date(entry.joined_at).toLocaleDateString(); $("d-duration").textContent = `${queue.slot_minutes} minutes`;
      if (offer?.status === "pending") { offerId = offer.id; $("badge").textContent = "Action needed"; $("offer-title").textContent = "Your slot is ready"; $("offer-sub").textContent = `You are next at ${queue.name}.`; $("details").hidden = false; $("actions").hidden = false; $("note").hidden = false; countdown(offer.expires_at); }
      else { $("badge").textContent = entry.status === "booked" ? "Booked" : "Waiting"; $("offer-title").textContent = entry.status === "booked" ? "Your appointment is booked" : "No offer right now"; $("offer-sub").textContent = entry.status === "waiting" ? "Stay in the queue. The fee office will call you when it is your turn." : `Current status: ${entry.status}.`; $("details").hidden = entry.status !== "booked"; $("actions").hidden = true; $("note").hidden = true; }
    } catch (error) { showError(error.message); }
  }
  async function respond(action) { if (!offerId) return; try { await QTURN_API.request(`/offers/${offerId}/${action}`, { method: "POST" }); await load(); } catch (error) { showError(error.message); } }
  document.addEventListener("DOMContentLoaded", () => { $("approve").addEventListener("click", () => respond("approve")); $("decline").addEventListener("click", () => respond("decline")); $("logout-link").addEventListener("click", async (e) => { e.preventDefault(); await QTURN_API.signOut(); location.href = "index.html"; }); load(); });
})();
