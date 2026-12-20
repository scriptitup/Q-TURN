/* Q-Turn dashboard script */

/* ---- Theme (runs immediately so the page never flashes the wrong colours) ---- */
const THEME_KEY = "qturn-theme";
const root = document.documentElement;

function savedTheme(){
  try { const t = localStorage.getItem(THEME_KEY); return t === "light" || t === "dark" ? t : null; }
  catch { return null; }
}
function currentTheme(){
  return savedTheme() || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
function applyTheme(t){
  root.setAttribute("data-theme", t);
  document.querySelectorAll(".theme button").forEach(b =>
    b.setAttribute("aria-pressed", String(b.dataset.theme === t)));
}
function chooseTheme(t){
  try { localStorage.setItem(THEME_KEY, t); } catch {}
  applyTheme(t);
}
if (savedTheme()) root.setAttribute("data-theme", savedTheme());

/* ---- Sample data. Replace with real API calls. ---- */
const QUEUES = [
  {name:"General Enquiries", wait:24, status:"active"},
  {name:"Customer Support",  wait:32, status:"active"},
  {name:"Consultation",      wait:30, status:"active"}
];
const DATA = {
  today: {total:1240,  wait:86, offers:324,  appr:238},
  week:  {total:7820,  wait:86, offers:2104, appr:1688},
  month: {total:31560, wait:86, offers:8890, appr:7412}
};

const fmt = n => n.toLocaleString("en-IN");
const $ = id => document.getElementById(id);
const esc = s => s.replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

function render(key){
  const d = DATA[key];
  $("s-total").textContent  = fmt(d.total);
  $("s-wait").textContent   = fmt(d.wait);
  $("s-offers").textContent = fmt(d.offers);
  $("s-appr").textContent   = fmt(d.appr);
  const body = $("rows");
  if (!QUEUES.length){
    body.innerHTML = '<tr><td colspan="4" class="empty">No active queues. Select New queue to create one.</td></tr>';
    return;
  }
  body.innerHTML = QUEUES.map(q =>
    '<tr><td>' + esc(q.name) + '</td><td class="num">' + q.wait + '</td>' +
    '<td><span class="pill ' + (q.status === "paused" ? "paused" : "") + '">' +
    (q.status === "paused" ? "Paused" : "Active") + '</span></td>' +
    '<td class="num"><button class="btn ghost" type="button" data-q="' + esc(q.name) + '">View</button></td></tr>'
  ).join("");
}

document.addEventListener("DOMContentLoaded", () => {
  applyTheme(currentTheme());

  document.querySelector(".theme").addEventListener("click", e => {
    const b = e.target.closest("button[data-theme]");
    if (b) chooseTheme(b.dataset.theme);
  });
  /* If no saved choice, follow OS changes live */
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (!savedTheme()) applyTheme(currentTheme());
  });

  $("range").addEventListener("change", e => render(e.target.value));

  $("new-queue").addEventListener("click", () => {
    const name = prompt("Queue name (example: Billing counter)");
    if (!name || !name.trim()) return;
    QUEUES.push({name:name.trim(), wait:0, status:"active"});
    render($("range").value);
  });

  $("rows").addEventListener("click", e => {
    const b = e.target.closest("button[data-q]");
    if (b) alert("Open queue: " + b.dataset.q + " (connect to queue detail page)");
  });

  render("today");
});