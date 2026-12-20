// Shared navigation behavior and access checks for authenticated Q-Turn pages.
const protectedPages = new Set(["dashboard.html", "join.html", "settings.html", "confirmation.html"]);
const currentPage = window.location.pathname.split("/").pop();
const navIcons = {
  dashboard: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/></svg>',
  queues: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.8"/><path d="M2 20c0-3.6 3.1-6 7-6s7 2.4 7 6z"/></svg>',
  confirmation: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/></svg>',
  settings: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17 2.1 2.1M4.9 19.1 7 17M17 7 2.1-2.1"/></svg>',
  logout: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/></svg>',
};

function renderSharedSidebar() {
  const aside = document.querySelector("aside");
  if (!aside) return;

  const menu = aside.querySelector(".menu");
  if (menu) {
    const active = currentPage === "settings.html" ? "settings"
      : currentPage === "confirmation.html" ? "confirmation"
      : currentPage === "queues.html" || currentPage === "join.html"
        || (currentPage === "dashboard.html" && location.hash === "#queues") ? "queues"
        : currentPage === "dashboard.html" ? "dashboard" : "";
    const items = [
      ["dashboard", "Dashboard", "dashboard.html"],
      ["queues", "Queues", currentPage === "dashboard.html" ? "#queues" : "dashboard.html#queues"],
       ["confirmation", "Queue status", "confirmation.html"],
      ["settings", "Settings", "settings.html"],
      ["logout", "Log out", "index.html"],
    ];
    menu.replaceChildren(...items.map(([key, label, href]) => {
      const link = document.createElement("a");
      link.href = href;
      link.dataset.nav = key;
      if (key === active) link.setAttribute("aria-current", "page");
      if (key === "logout") link.setAttribute("data-logout", "");
      link.innerHTML = navIcons[key];
      link.append(document.createTextNode(label));
      if (menu.tagName === "UL") {
        const item = document.createElement("li");
        item.append(link);
        return item;
      }
      return link;
    }));
    menu.setAttribute("aria-label", "Main navigation");
  }

  const brand = aside.querySelector(".brand");
  if (brand && !brand.querySelector("svg")) {
    brand.insertAdjacentHTML("afterbegin", '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" fill="none" stroke="var(--ring)" stroke-width="15"/><path d="M52 52 96 70 82 90 62 80 44 94Z" fill="var(--teal)"/></svg>');
  }

  let help = aside.querySelector(".help");
  if (!help) {
    help = document.createElement("div");
    help.className = "help";
    aside.append(help);
  }
  const faq = document.createElement("a");
  faq.href = "index.html#faq";
  faq.textContent = "Check the FAQ";
  help.replaceChildren(document.createTextNode("Need help?"), document.createElement("br"), faq);
}

document.addEventListener("DOMContentLoaded", renderSharedSidebar);

if (protectedPages.has(currentPage)) {
  document.documentElement.classList.add("qturn-auth-pending");
  const style = document.createElement("style");
  style.textContent = ".qturn-auth-pending body{visibility:hidden}";
  document.head.append(style);

  QTURN_API.session().then((session) => {
    if (session) {
      document.documentElement.classList.remove("qturn-auth-pending");
      return;
    }

    const next = currentPage + window.location.hash;
    window.location.replace(`login.html?next=${encodeURIComponent(next)}`);
  }).catch(() => {
    const next = currentPage + window.location.hash;
    window.location.replace(`login.html?next=${encodeURIComponent(next)}`);
  });
}

document.addEventListener("click", async (event) => {
  const link = event.target.closest("[data-logout]");
  if (!link) return;
  event.preventDefault();
  link.setAttribute("aria-busy", "true");
  try { await QTURN_API.signOut(); } finally { window.location.href = "index.html"; }
});
