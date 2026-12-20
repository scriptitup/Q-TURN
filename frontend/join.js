(() => {
  const $ = (id) => document.getElementById(id); let queue = null;
  const fail = (text) => { $("message").textContent = text || ""; };
  async function auth() { const session = await QTURN_API.session(); if (!session) { location.href = "login.html?next=join.html"; return false; } return true; }
  const preset = new URLSearchParams(location.search).get("queue"); if (preset) $("queue-id").value = preset;
  $("preview").addEventListener("click", async () => { if (!(await auth())) return; try { const id = $("queue-id").value.trim(); if (!id) throw new Error("Enter a queue ID first."); queue = (await QTURN_API.request(`/queues/${encodeURIComponent(id)}`)).queue; $("queue-name").textContent = queue.name; $("queue-service").textContent = queue.service_name; $("queue-state").textContent = `Status: ${queue.status}`; $("queue-count").textContent = Number(queue.waiting_count || 0); $("queue-preview").hidden = false; $("join").disabled = queue.status !== "open"; fail(""); } catch (e) { fail(e.message); } });
  $("join").addEventListener("click", async () => { try { const id = queue.id; await QTURN_API.request(`/queues/${encodeURIComponent(id)}/join`, { method:"POST" }); localStorage.setItem("qturn-student-queue-id", id); location.href = "offers.html"; } catch (e) { fail(e.message); } });
})();
