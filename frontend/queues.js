(() => {
  const $ = id => document.getElementById(id);
  const api = (window.QTURN_CONFIG?.apiBaseUrl || "https://q-turn.roshanmallick2025.workers.dev").replace(/\/$/, "");
  const themeKey = "qturn-theme";
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    document.querySelectorAll(".theme button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.theme === theme)));
  }
  function card(queue) {
    const article = document.createElement("article");
    article.className = "qcard";
    article.innerHTML = '<div class="qhead"><div><h3></h3><span class="cat"></span></div><span class="pill">Open</span></div><div class="meta"><div class="stat"><b class="waiting"></b><span>Waiting</span></div><div class="stat"><b class="slot"></b><span>Turn length</span></div><div class="stat"><b class="org"></b><span>Host</span></div></div><div class="acts"><a class="btn" href="join.html">Join queue</a></div>';
    article.querySelector("h3").textContent = queue.name;
    article.querySelector(".cat").textContent = queue.service_name;
    article.querySelector(".waiting").textContent = Number(queue.waiting_count || 0);
    article.querySelector(".slot").textContent = `${queue.slot_minutes} min`;
    article.querySelector(".org").textContent = queue.organization_name || "Q-Turn";
    article.querySelector("a").href = `join.html?queue=${encodeURIComponent(queue.id)}`;
    return article;
  }
  async function createQueue() {
    const session = await QTURN_API.session();
    if (!session) { location.href = "login.html?next=queues.html"; return; }
    const dialog = $("queue-dialog");
    dialog.showModal();
    const result = await new Promise(resolve => dialog.addEventListener("close", () => resolve(dialog.returnValue), { once: true }));
    if (result !== "default") return;
    try {
      const name = $("queue-name-input").value.trim();
      const service = $("service-name-input").value.trim();
      if (!name || !service) return;
      const org = await QTURN_API.request("/organizations", { method: "POST", body: JSON.stringify({ name: "College Fee Office" }) });
      await QTURN_API.request("/queues", { method: "POST", body: JSON.stringify({ organization_id: org.organization.id, name, service_name: service, slot_minutes: Number($("slot-minutes-input").value), status: "open" }) });
      $("msg").textContent = "Queue created and open. Students can join it below.";
      await load();
    } catch (error) { $("msg").textContent = error.message || "Unable to create queue."; }
  }
  async function load() {
    try {
      const response = await fetch(`${api}/queues/available`);
      const data = await response.json();
      const list = $("list"); list.replaceChildren();
      if (!response.ok) throw new Error(data.message || "Unable to load queues.");
      if (!data.queues?.length) list.innerHTML = '<p class="empty">No open queues are available right now.</p>';
      else data.queues.forEach(queue => list.append(card(queue)));
      $("msg").textContent = `${data.queues?.length || 0} open queue${data.queues?.length === 1 ? "" : "s"}`;
    } catch (error) { $("msg").textContent = error.message || "Unable to load available queues."; }
  }
  document.addEventListener("DOMContentLoaded", () => {
    $("sub").textContent = "Create a queue or join an open service.";
    applyTheme(localStorage.getItem(themeKey) || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
    document.querySelector(".theme")?.addEventListener("click", event => {
      const button = event.target.closest("button[data-theme]");
      if (!button) return;
      localStorage.setItem(themeKey, button.dataset.theme); applyTheme(button.dataset.theme);
    });
    $("create-queue").addEventListener("click", createQueue); load();
  });
})();
