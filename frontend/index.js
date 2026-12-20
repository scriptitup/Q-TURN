/* Q-Turn landing page. Theme logic matches dashboard.js and settings.js (same saved key). */
const THEME_KEY = "qturn-theme";
const root = document.documentElement;
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

const savedTheme = () => { const t = lsGet(THEME_KEY); return t === "light" || t === "dark" ? t : null; };
const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
const effectiveTheme = () => savedTheme() || (systemDark() ? "dark" : "light");

/* Run now, in <head>, so the page never flashes the wrong colours */
if (savedTheme()) root.setAttribute("data-theme", savedTheme());

function syncButtons(){
  const eff = effectiveTheme();
  document.querySelectorAll(".theme button").forEach(b =>
    b.setAttribute("aria-pressed", String(b.dataset.theme === eff)));
}
function setTheme(t){
  lsSet(THEME_KEY, t);
  root.setAttribute("data-theme", t);
  syncButtons();
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".theme button").forEach(b =>
    b.addEventListener("click", () => setTheme(b.dataset.theme)));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncButtons);
  syncButtons();
});