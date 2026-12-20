(() => {
  const $ = id => document.getElementById(id);
  const api = (window.QTURN_CONFIG?.apiBaseUrl || "https://q-turn.roshanmallick2025.workers.dev").replace(/\/$/, "");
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
  document.addEventListener("DOMContentLoaded", () => { $("sub").textContent = "Find an open service and join its queue."; load(); });
})();
