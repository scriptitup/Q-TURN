(() => {
  const $ = id => document.getElementById(id);
  const queueId = () => new URLSearchParams(location.search).get("queue") || localStorage.getItem("qturn-student-queue-id");
  const error = text => { $("error").textContent = text || ""; };
  async function load() {
    const id = queueId(); if (!id) { error("No queue selected. Join a queue first."); return; }
    try {
      const data = await QTURN_API.request(`/queues/${encodeURIComponent(id)}/status`);
      const { queue, entry, offer } = data;
      $("queue-name").textContent = `${queue.name} · ${queue.service_name}`;
      $("token").textContent = `#${entry.queue_number}`; $("waiting").textContent = Number(queue.waiting_count || 0); $("duration").textContent = `${queue.slot_minutes} min`;
      if (offer?.status === "pending") { $("status-badge").textContent = "Waiting for host"; $("status-title").textContent = "Your turn is being confirmed"; $("status-message").textContent = "The host will approve or decline your turn from the queue dashboard."; }
      else if (entry.status === "booked") { $("status-badge").textContent = "Confirmed"; $("status-title").textContent = "Your appointment is confirmed"; $("status-message").textContent = "Please go to the fee counter for your turn."; }
      else { $("status-badge").textContent = "Waiting"; $("status-title").textContent = "You are in the queue"; $("status-message").textContent = "The host will call the next person when it is your turn."; }
      error("");
    } catch (e) { error(e.message); }
  }
  document.addEventListener("DOMContentLoaded", () => { $("refresh").addEventListener("click", load); load(); });
})();
