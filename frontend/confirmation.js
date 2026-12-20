(() => {
  const $ = id => document.getElementById(id);
  const queueId = () => new URLSearchParams(location.search).get("queue") || localStorage.getItem("qturn-student-queue-id");
  let offerId = null;
  const error = text => { $("error").textContent = text || ""; };
  async function load() {
    const id = queueId(); if (!id) { error("No queue selected. Join a queue first."); return; }
    try {
      const data = await QTURN_API.request(`/queues/${encodeURIComponent(id)}/status`);
      const { queue, entry, offer } = data;
      $("queue-name").textContent = `${queue.name} · ${queue.service_name}`;
      $("token").textContent = `#${entry.queue_number}`; $("waiting").textContent = Number(queue.waiting_count || 0); $("duration").textContent = `${queue.slot_minutes} min`;
      offerId = offer?.status === "pending" ? offer.id : null; $("actions").hidden = !offerId;
      if (offerId) { $("status-badge").textContent = "Action needed"; $("status-title").textContent = "Your turn is ready"; $("status-message").textContent = "Approve to confirm your appointment, or decline to let the next person be called."; }
      else if (entry.status === "booked") { $("status-badge").textContent = "Confirmed"; $("status-title").textContent = "Your appointment is confirmed"; $("status-message").textContent = "Please go to the fee counter for your turn."; }
      else { $("status-badge").textContent = "Waiting"; $("status-title").textContent = "You are in the queue"; $("status-message").textContent = "The host will call the next person when it is your turn."; }
      error("");
    } catch (e) { error(e.message); }
  }
  async function respond(action) { if (!offerId) return; try { await QTURN_API.request(`/offers/${offerId}/${action}`, { method:"POST" }); await load(); } catch (e) { error(e.message); } }
  document.addEventListener("DOMContentLoaded", () => { $("approve").addEventListener("click", () => respond("approve")); $("decline").addEventListener("click", () => respond("decline")); $("refresh").addEventListener("click", load); load(); });
})();
