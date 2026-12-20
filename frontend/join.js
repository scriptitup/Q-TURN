(() => {
  const $ = (id) => document.getElementById(id); let queue = null;
  const fail = (text) => { $("message").textContent = text || ""; };
  async function auth() { const session = await QTURN_API.session(); if (!session) { location.href = "login.html?next=join.html"; return false; } return true; }
  async function showStatus(id) {
    if (!(await auth())) return;
    try {
      const data = await QTURN_API.request(`/queues/${encodeURIComponent(id)}/status`);
      const { queue, entry } = data;
      $("join-form").hidden = true; $("queue-status").hidden = false;
      $("page-title").textContent = "Your queue status"; $("page-subtitle").textContent = queue.name;
      $("status-count").textContent = Number(queue.waiting_count || 0);
      $("status-token").textContent = `Your token: #${entry.queue_number}`;
      $("status-title").textContent = entry.status === "offered" ? "Your turn is ready" : entry.status === "booked" ? "Your turn is confirmed" : "You are in the queue";
      $("status-subtitle").textContent = entry.status === "offered" ? "Approve or decline this offer from the Confirmation page." : entry.status === "booked" ? "Your appointment is confirmed." : "The host will call the next person from the dashboard.";
      fail("");
    } catch (e) { fail(e.message); }
  }
  const preset = new URLSearchParams(location.search).get("queue"); if (preset) $("queue-id").value = preset;
  $("preview").addEventListener("click", async () => { if (!(await auth())) return; try { const id = $("queue-id").value.trim(); if (!id) throw new Error("Enter a queue ID first."); queue = (await QTURN_API.request(`/queues/${encodeURIComponent(id)}`)).queue; $("queue-name").textContent = queue.name; $("queue-service").textContent = queue.service_name; $("queue-state").textContent = `Status: ${queue.status}`; $("queue-count").textContent = Number(queue.waiting_count || 0); $("queue-preview").hidden = false; $("join").disabled = queue.status !== "open"; fail(""); } catch (e) { fail(e.message); } });
  $("join").addEventListener("click", async () => { try { const id = queue.id; await QTURN_API.request(`/queues/${encodeURIComponent(id)}/join`, { method:"POST" }); localStorage.setItem("qturn-student-queue-id", id); location.href = `join.html?queue=${encodeURIComponent(id)}&joined=1`; } catch (e) { fail(e.message); } });
  $("refresh-status").addEventListener("click", () => showStatus(new URLSearchParams(location.search).get("queue") || localStorage.getItem("qturn-student-queue-id")));
  if (new URLSearchParams(location.search).get("joined") === "1") showStatus(new URLSearchParams(location.search).get("queue") || localStorage.getItem("qturn-student-queue-id"));
})();
