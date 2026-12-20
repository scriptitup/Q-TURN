/* Q-Turn settings. Two roles: "customer" (joins queues) and "host" (runs queues). */
const THEME_KEY = "qturn-theme", ROLE_KEY = "qturn-role", DATA_KEY = "qturn-settings";
const root = document.documentElement;

const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const lsDel = k => { try { localStorage.removeItem(k); } catch {} };

/* ---- Theme: applied immediately to avoid a colour flash ---- */
const savedTheme = () => { const t = lsGet(THEME_KEY); return t === "light" || t === "dark" ? t : null; };
if (savedTheme()) root.setAttribute("data-theme", savedTheme());
const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
function effectiveTheme(){ return savedTheme() || (systemDark() ? "dark" : "light"); }
function syncThemeUI(){
  const eff = effectiveTheme(), choice = savedTheme() || "system";
  document.querySelectorAll(".theme button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.theme === eff)));
  document.querySelectorAll(".seg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.choice === choice)));
}
function setTheme(choice){               // "light" | "dark" | "system"
  if (choice === "system"){ lsDel(THEME_KEY); root.removeAttribute("data-theme"); }
  else { lsSet(THEME_KEY, choice); root.setAttribute("data-theme", choice); }
  syncThemeUI();
}

/* ---- Field definitions per role (the page is built from these) ---- */
const THEME_FIELD = {type:"theme", label:"Colour theme", hint:"Applies right away on this device"};
const SECTIONS = {
  customer: [
    {title:"Your details", desc:"Shown to the host when you join a queue.", fields:[
      {key:"name",  type:"text",  label:"Full name", def:"", required:true, ph:"Your name"},
      {key:"email", type:"email", label:"Email", def:"", required:true, ph:"you@example.com"}]},
    {title:"Notifications", desc:"How Q-Turn reaches you when your turn comes.", fields:[
      {key:"channel", type:"select", label:"Send alerts by", def:"push",
        options:[["push","Push notification"],["email","Email"],["both","Push and email"]]},
      {key:"notifyOffer", type:"toggle", label:"Tell me when my turn is called", hint:"You can check your live queue status", def:true},
      {key:"notifyAhead", type:"toggle", label:"Warn me before my turn", def:false},
      {key:"aheadCount", type:"number", label:"Warn me when this many people are ahead", def:3, min:1, max:50, showIf:"notifyAhead"}]},
    {title:"Privacy", fields:[
      {key:"showName", type:"toggle", label:"Show my name to others in the queue", hint:"Off shows only your token number", def:false},
      {key:"keepHistory", type:"toggle", label:"Keep my queue history", def:true}]},
    {title:"Appearance", fields:[THEME_FIELD]}
  ],
  host: [
    {title:"Your organisation", desc:"Shown to people who join your queues.", fields:[
      {key:"orgName", type:"text",  label:"Organisation name", def:"", required:true, ph:"Name of your business or office"},
      {key:"email",   type:"email", label:"Contact email", def:"", required:true, ph:"desk@example.com"}]},
    {title:"Queue rules", desc:"Defaults for every new queue you create.", fields:[
      {key:"slotMinutes", type:"select", label:"Length of each turn", def:"10",
        options:[["5","5 minutes"],["10","10 minutes"],["15","15 minutes"],["20","20 minutes"],["30","30 minutes"]]},
      {key:"maxQueue", type:"number", label:"Most people allowed in a queue", def:200, min:1, max:1000},
      {key:"autoMove", type:"toggle", label:"Move to the next person if there is no reply", def:true},
      {key:"offerTimeout", type:"select", label:"Time to reply to an offer", def:"30", showIf:"autoMove",
        options:[["10","10 minutes"],["30","30 minutes"],["60","1 hour"],["120","2 hours"],["1440","24 hours"]]},
      {key:"allowRejoin", type:"toggle", label:"Let people rejoin after declining", hint:"Off sends them to the back only if they join again", def:false}]},
    {title:"Working hours", desc:"Queue calls are only made inside these hours.", fields:[
      {key:"opens",  type:"time", label:"Opens",  def:"09:00"},
      {key:"closes", type:"time", label:"Closes", def:"18:00"}]},
    {title:"Host alerts", fields:[
      {key:"notifyJoin",    type:"toggle", label:"Alert me when someone joins", def:false},
      {key:"notifyDecline", type:"toggle", label:"Alert me when a queue call is missed", def:true}]},
    {title:"FAQ assistant", desc:"Answers questions using only the text below.", fields:[
      {key:"faqOn", type:"toggle", label:"Turn on the FAQ assistant", def:true},
      {key:"faqText", type:"textarea", label:"FAQ text", stack:true, showIf:"faqOn", max:2000,
        def:"Counter hours: 9 AM to 6 PM, Monday to Saturday.\nBring a photo ID.\nPayment: cash, card or UPI."}]},
    {title:"Appearance", fields:[THEME_FIELD]}
  ]
};

const COPY = {
  host: "Control how your queues run and how people reach you.",
  customer: "Control how you join queues and get notified."
};
const ICONS = {
  grid:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="5" rx="2"/><rect x="13" y="10" width="8" height="11" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/></svg>',
  people:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="8" r="3.5"/><circle cx="17" cy="9" r="2.8"/><path d="M2 20c0-3.6 3.1-6 7-6s7 2.4 7 6z"/></svg>',
  mail:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5h18v14H3zm2 2.5 7 5 7-5V7H5z"/></svg>',
  clock:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
  confirm:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/></svg>',
  logout:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/></svg>'
};

/* ---- State ---- */
const defaultsFor = role => Object.fromEntries(
  SECTIONS[role].flatMap(s => s.fields).filter(f => f.key).map(f => [f.key, f.def]));
let role = lsGet(ROLE_KEY) === "host" ? "host" : "customer";
let state = {customer: defaultsFor("customer"), host: defaultsFor("host")};
let dirty = false;
try {
  const saved = JSON.parse(lsGet(DATA_KEY) || "{}");
  for (const r of ["customer","host"]) state[r] = {...state[r], ...(saved[r] || {})};
} catch {}

async function loadAccountDetails(){
  const nameEl = $("account-name");
  const emailEl = $("account-email");
  const messageEl = $("account-message");

  try {
    const session = await window.QTURN_API.session();
    const user = session && session.user;
    if (!user){
      nameEl.textContent = "Not signed in";
      emailEl.textContent = "Not signed in";
      messageEl.textContent = "Sign in to view your account details.";
      return;
    }

    const metadata = user.user_metadata || {};
    const authName = [metadata.full_name, metadata.name]
      .find(value => typeof value === "string" && value.trim())?.trim();
    const savedName = typeof state.customer.name === "string" ? state.customer.name.trim() : "";
    const name = authName || savedName;
    const email = typeof user.email === "string" && user.email.trim()
      ? user.email.trim()
      : state.customer.email;

    nameEl.textContent = name || "Name not set";
    emailEl.textContent = email || "Email not available";
    messageEl.textContent = "These details come from your signed-in account.";

    if (!dirty){
      if (name) state.customer.name = name;
      if (email) state.customer.email = email;
      if (role === "customer"){
        const nameInput = document.querySelector('.row[data-key="name"] input');
        const emailInput = document.querySelector('.row[data-key="email"] input');
        if (nameInput) nameInput.value = state.customer.name;
        if (emailInput) emailInput.value = state.customer.email;
      }
    }
  } catch (error) {
    nameEl.textContent = "Unavailable";
    emailEl.textContent = "Unavailable";
    messageEl.textContent = error instanceof Error ? error.message : "Could not load account details.";
  }
}

/* ---- DOM helper (text is always set as text, never as HTML) ---- */
function h(tag, props = {}, ...kids){
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)){
    if (k === "class") e.className = v;
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  kids.flat().forEach(c => e.append(c));
  return e;
}
const $ = id => document.getElementById(id);

function control(f, labelId){
  const val = state[role][f.key];
  const set = v => { state[role][f.key] = v; markDirty(); refreshVisibility(); };
  if (f.type === "toggle"){
    return h("button", {class:"switch", type:"button", role:"switch", "aria-checked":String(!!val), "aria-labelledby":labelId,
      onclick(e){ const on = e.currentTarget.getAttribute("aria-checked") !== "true"; e.currentTarget.setAttribute("aria-checked", String(on)); set(on); }});
  }
  if (f.type === "select"){
    const s = h("select", {"aria-labelledby":labelId, onchange:e => set(e.target.value)},
      f.options.map(([v, t]) => h("option", {value:v, text:t})));
    s.value = val; return s;
  }
  if (f.type === "textarea"){
    const t = h("textarea", {"aria-labelledby":labelId, maxlength:f.max, rows:5, oninput:e => set(e.target.value)});
    t.value = val; return t;
  }
  const i = h("input", {type:f.type, "aria-labelledby":labelId, placeholder:f.ph, min:f.min, max:f.max,
    oninput:e => set(f.type === "number" ? e.target.value : e.target.value)});
  i.value = val; return i;
}

function themeControl(labelId){
  const seg = h("div", {class:"seg", role:"group", "aria-labelledby":labelId});
  [["light","Light"],["dark","Dark"],["system","Device"]].forEach(([v, t]) =>
    seg.append(h("button", {type:"button", "data-choice":v, text:t, onclick:() => setTheme(v)})));
  return seg;
}

function renderForm(){
  const box = $("form"); box.replaceChildren();
  SECTIONS[role].forEach((sec, si) => {
    const rows = h("div", {class:"rows"});
    sec.fields.forEach((f, fi) => {
      const id = "lab-" + si + "-" + fi;
      const lab = h("div", {class:"lab"}, h("span", {class:"name", id, text:f.label}), f.hint ? h("span", {class:"hint", text:f.hint}) : null);
      const row = h("div", {class:"row" + (f.stack ? " stack" : ""), "data-key":f.key || "", "data-showif":f.showIf || ""},
        lab, f.type === "theme" ? themeControl(id) : control(f, id),
        h("p", {class:"err", id:"err-" + (f.key || "x"), hidden:true}));
      rows.append(row);
    });
    box.append(h("section", {class:"panel"}, h("h2", {text:sec.title}), sec.desc ? h("p", {text:sec.desc}) : null, rows));
  });
  refreshVisibility();
}

function refreshVisibility(){
  document.querySelectorAll(".row[data-showif]").forEach(r => {
    const k = r.dataset.showif;
    r.hidden = !!k && !state[role][k];
  });
}

/* ---- Menu, header, role tabs ---- */
function renderChrome(){
  $("sub").textContent = COPY[role];
  document.querySelectorAll(".roles button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.role === role)));
}

/* ---- Save / reset / validation ---- */
function setStatus(msg, kind){ const s = $("status"); s.textContent = msg || ""; s.className = "status" + (kind ? " " + kind : ""); }
function markDirty(){ dirty = true; $("save").disabled = false; setStatus("Unsaved changes"); }

function validate(){
  let ok = true, first = null;
  document.querySelectorAll(".row").forEach(r => { r.classList.remove("invalid"); const e = r.querySelector(".err"); e.hidden = true; });
  const fail = (key, msg) => {
    const r = document.querySelector('.row[data-key="' + key + '"]'); if (!r) return;
    r.classList.add("invalid"); const e = r.querySelector(".err"); e.textContent = msg; e.hidden = false;
    ok = false; first = first || r;
  };
  const s = state[role];
  SECTIONS[role].flatMap(x => x.fields).forEach(f => {
    const v = s[f.key];
    if (f.showIf && !s[f.showIf]) return;
    if (f.required && !String(v).trim()) fail(f.key, "Enter your " + f.label.toLowerCase() + ".");
    else if (f.type === "email" && String(v).trim() && !/^\S+@\S+\.\S+$/.test(v)) fail(f.key, "Enter an email like name@example.com.");
    else if (f.type === "number"){
      const n = Number(v);
      if (!Number.isInteger(n) || n < f.min || n > f.max) fail(f.key, "Enter a whole number from " + f.min + " to " + f.max + ".");
    }
  });
  if (role === "host" && s.opens && s.closes && s.opens >= s.closes) fail("closes", "Closing time must be after opening time.");
  if (first) first.scrollIntoView({block:"center"});
  return ok;
}

function save(){
  if (!validate()){ setStatus("Fix the highlighted fields", "bad"); return; }
  lsSet(DATA_KEY, JSON.stringify(state));
  dirty = false; $("save").disabled = true; setStatus("Settings saved", "ok");
}
function resetDefaults(){
  state[role] = defaultsFor(role); renderForm(); markDirty(); setStatus("Defaults restored. Save to keep them.");
}
function switchRole(next){
  if (next === role) return;
  role = next; lsSet(ROLE_KEY, role);
  renderChrome(); renderForm(); syncThemeUI();
  setStatus(dirty ? "Unsaved changes" : "");   /* edits on either tab are kept in memory and saved together */
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".roles button").forEach(b => b.addEventListener("click", () => switchRole(b.dataset.role)));
  $("save").addEventListener("click", save);
  $("reset").addEventListener("click", resetDefaults);
  document.querySelectorAll(".theme button").forEach(b => b.addEventListener("click", () => setTheme(b.dataset.theme)));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncThemeUI);
  renderChrome(); renderForm(); syncThemeUI(); loadAccountDetails();
});
