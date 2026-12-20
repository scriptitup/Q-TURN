// Shared navigation behavior and access checks for authenticated Q-Turn pages.
const protectedPages = new Set(["dashboard.html", "join.html", "settings.html", "confirmation.html"]);
const currentPage = window.location.pathname.split("/").pop();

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
