// Shared navigation behavior for existing Q-Turn pages.
document.addEventListener("click", async (event) => {
  const link = event.target.closest("[data-logout]");
  if (!link) return;
  event.preventDefault();
  link.setAttribute("aria-busy", "true");
  try { await QTURN_API.signOut(); } finally { window.location.href = "index.html"; }
});
