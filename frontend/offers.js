(() => {
  const $ = (id) => document.getElementById(id);
  let timer = null;
  const queueId = () => localStorage.getItem("qturn-student-queue-id") || localStorage.getItem("qturn-admin-queue-id");
  const showError = (text) => { $("error").hidden = !text; $("error").textContent = text || ""; };
  const countdown = (expires) => { clearInterval(timer); const update = () => { const seconds = Math.max(0, Math.floor((Date.parse(expires) - Date.now()) / 1000)); $("countdown").textContent = `${String(Math.floor(seconds / 60)).padStart(2,"0")}:${String(seconds % 60).padStart(2,"0")}`; if (!seconds) { clearInterval(timer); load(); } }; update(); timer = setInterval(update, 1000); };
  async function load() {
    try {
      const session = await QTURN_API.session(); if (!session) { location.href = "login.html?next=offers.html"; return; }
      const id = queueId(); if (!id) { $("offer-title").textContent = "No queue selected"; $("offer-sub").textContent = "Join a queue first, then your offers will appear here."; return; }
      const data = await QTURN_API.request(`/queues/${encodeURIComponent(id)}/status`); const { entry, offer, queue } = data;
      $("d-token").textContent = `#${entry.queue_number}`; $("d-date").textContent = new Date(entry.joined_at).toLocaleDateString(); $("d-duration").textContent = `${queue.slot_minutes} minutes`;
      if (entry.status === "booked") { $("badge").textContent = "Your turn"; $("offer-title").textContent = "Your appointment is booked"; $("offer-sub").textContent = `The host has called you at ${queue.name}.`; $("details").hidden = false; $("note").hidden = true; }
      else { $("badge").textContent = "Waiting"; $("offer-title").textContent = "You are in the queue"; $("offer-sub").textContent = `There are ${Number(queue.waiting_count || 0)} people currently waiting.`; $("details").hidden = false; $("note").hidden = false; $("note").textContent = "The host will call the next person directly."; }
    } catch (error) { showError(error.message); }
  }
  document.addEventListener("DOMContentLoaded", () => { load(); });
})();
