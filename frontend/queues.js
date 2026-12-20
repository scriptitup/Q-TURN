/* Q-Turn queues page. Two views: "customer" (joins queues) and "host" (runs queues).
   Queue data is kept in the browser (localStorage) so both views share it. Replace with API calls later. */
const KEYS = {theme:"qturn-theme", role:"qturn-role", data:"qturn-queues"};
const root = document.documentElement;
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

/* ---- Theme (runs now, in <head>) ---- */
const savedTheme = () => { const t = lsGet(KEYS.theme); return t === "light" || t === "dark" ? t : null; };
const systemDark = () => matchMedia("(prefers-color-scheme: dark)").matches;
const effectiveTheme = () => savedTheme() || (systemDark() ? "dark" : "light");
if (savedTheme()) root.setAttribute("data-theme", savedTheme());
function syncTheme(){
  const eff = effectiveTheme();
  document.querySelectorAll(".theme button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.theme === eff)));
}
function setTheme(t){ lsSet(KEYS.theme, t); root.setAttribute("data-theme", t); syncTheme(); }

/* ---- Data ---- */
const CATS = ["Banks","Hospitals","Government","Salons","Restaurants","Others"];
const pad = n => String(n).padStart(3, "0");
function mk(id, name, cat, prefix, slot, names, status = "active"){
  return {id, name, cat, prefix, slot, status, next:names.length + 1,
    people:names.map((n, i) => ({token:prefix + "-" + pad(i + 1), name:n, status:"joined"}))};
}
function seed(){
  return {me:null, queues:[
    mk("q1","Cash Counter","Banks","B",8,["Asha","Ravi","Meera","Dev"]),
    mk("q2","Outpatient Desk","Hospitals","H",10,["Isha","Kabir","Naina","Omar","Tara","Vik"]),
    mk("q3","Passport Help","Government","P",15,["Anil","Sana"]),
    mk("q4","Walk-in Haircut","Salons","S",30,["Rhea"],"paused"),
    mk("q5","General Enquiries","Others","G",10,[])
  ]};
}
function load(){
  try { const d = JSON.parse(lsGet(KEYS.data)); if (d && Array.isArray(d.queues)) return d; } catch {}
  return seed();
}
let S = load();
const save = () => lsSet(KEYS.data, JSON.stringify(S));

let role = lsGet(KEYS.role) === "host" ? "host" : "customer";
let sel = null, term = "", statusF = "all", catF = "All";

const live = p => p.status === "joined" || p.status === "offered";
const waiting = q => q.people.filter(live).length;
const ahead = (q, p) => q.people.slice(0, q.people.indexOf(p)).filter(live).length;
const qById = id => S.queues.find(q => q.id === id);
const STATUS = {joined:["Waiting",""], offered:["Offer sent","warn"], booked:["Booked",""], declined:["Declined","off"], expired:["Expired","off"]};

/* ---- DOM helper (text always set as text, never HTML) ---- */
const $ = id => document.getElementById(id);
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
const pill = (text, cls = "") => h("span", {class:"pill " + cls, text});
const stat = (label, value) => h("div", {class:"stat"}, h("b", {text:String(value)}), h("span", {text:label}));
function say(text, bad){ const m = $("msg"); m.textContent = text || ""; m.className = "msg" + (bad ? " bad" : ""); }

/* ---- Actions ---- */
function callNext(q){
  if (q.people.some(p => p.status === "offered")) return say("Wait for a reply to the current offer first.", true);
  const p = q.people.find(x => x.status === "joined");
  if (!p) return say("No one is waiting in " + q.name + ".", true);
  p.status = "offered"; save(); renderAll(); say("Offer sent to " + p.token + ".");
}
function respond(q, p, approve){
  p.status = approve ? "booked" : "declined";
  if (!approve && S.me && S.me.token === p.token) S.me = null;
  if (approve) say("Turn booked for " + p.token + ".");
  else {
    const n = q.people.find(x => x.status === "joined");     /* a declined offer moves to the next person */
    if (n){ n.status = "offered"; say(p.token + " declined. Offer moved to " + n.token + "."); }
    else say(p.token + " declined. No one else is waiting.");
  }
  save(); renderAll();
}
function removePerson(q, p){
  q.people.splice(q.people.indexOf(p), 1);
  if (S.me && S.me.token === p.token) S.me = null;
  save(); renderAll(); say(p.token + " removed.");
}
function togglePause(q){ q.status = q.status === "paused" ? "active" : "paused"; save(); renderAll(); say(q.name + (q.status === "paused" ? " paused." : " resumed.")); }
function addQueue(name, cat, slot){
  const base = name.trim().charAt(0).toUpperCase() || "Q";
  S.queues.push(mk("q" + Date.now(), name.trim(), cat, base, Number(slot), []));
  save(); renderAll(); say("Added queue: " + name.trim());
}
function join(q){
  if (S.me) return say("Leave your current queue before joining another.", true);
  if (q.status === "paused") return say(q.name + " is paused.", true);
  const token = q.prefix + "-" + pad(q.next++);
  q.people.push({token, name:"You", status:"joined", me:true});
  S.me = {qid:q.id, token}; save(); renderAll(); say("You joined " + q.name + ". Your token is " + token + ".");
}
function leave(){
  const q = S.me && qById(S.me.qid);
  if (q){ const p = q.people.find(x => x.token === S.me.token); if (p) q.people.splice(q.people.indexOf(p), 1); }
  S.me = null; save(); renderAll(); say("You left the queue.");
}

/* ---- Tools (top controls, rebuilt only when the view changes) ---- */
function renderTools(){
  const t = $("tools"); t.replaceChildren();
  const search = h("input", {type:"search", placeholder:"Search queues", "aria-label":"Search queues", value:term,
    oninput(e){ term = e.target.value; renderList(); }});
  t.append(search);
  if (role === "host"){
    const f = h("select", {"aria-label":"Filter by status", onchange(e){ statusF = e.target.value; renderList(); }},
      [["all","All statuses"],["active","Active"],["paused","Paused"]].map(([v, l]) => h("option", {value:v, text:l})));
    f.value = statusF;
    t.append(f, h("button", {class:"btn", type:"button", text:"New queue", onclick(){ const n = $("newq"); n.hidden = !n.hidden; if (!n.hidden) $("nq-name").focus(); }}));
  } else {
    const chips = h("div", {class:"chips", role:"group", "aria-label":"Category"});
    ["All", ...CATS].forEach(c => chips.append(h("button", {type:"button", text:c, "aria-pressed":String(catF === c),
      onclick(){ catF = c; chips.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(b.textContent === c))); renderList(); }})));
    t.append(chips);
  }
  $("newq").hidden = true;
}

/* ---- Lists ---- */
function visible(){
  const s = term.trim().toLowerCase();
  return S.queues.filter(q =>
    (!s || q.name.toLowerCase().includes(s) || q.cat.toLowerCase().includes(s)) &&
    (role === "host" ? (statusF === "all" || q.status === statusF) : (catF === "All" || q.cat === catF)));
}
function card(q){
  const w = waiting(q);
  const head = h("div", {class:"qhead"}, h("div", {}, h("h3", {text:q.name}), h("span", {class:"cat", text:q.cat})),
    q.status === "paused" ? pill("Paused", "warn") : pill("Active"));
  const meta = h("div", {class:"meta"}, stat("Waiting", w), stat("Turn", q.slot + " min"), stat("Est. wait", w * q.slot + " min"));
  const acts = h("div", {class:"acts"});
  if (role === "host"){
    acts.append(
      h("button", {class:"btn ghost", type:"button", "aria-label":(sel === q.id ? "Close " : "Open ") + q.name, text:sel === q.id ? "Close" : "Open",
        onclick(){ sel = sel === q.id ? null : q.id; renderAll(); }}),
      h("button", {class:"btn ghost", type:"button", "aria-label":(q.status === "paused" ? "Resume " : "Pause ") + q.name,
        text:q.status === "paused" ? "Resume" : "Pause", onclick:() => togglePause(q)}));
  } else {
    const mineHere = S.me && S.me.qid === q.id;
    const b = h("button", {class:"btn", type:"button", "aria-label":"Join " + q.name, text:mineHere ? "Joined" : "Join queue", onclick:() => join(q)});
    if (mineHere || q.status === "paused" || S.me) b.disabled = true;
    acts.append(b);
  }
  return h("article", {class:"qcard" + (role === "host" && sel === q.id ? " sel" : "")}, head, meta, acts);
}
function renderList(){
  const list = $("list"); list.replaceChildren();
  const qs = visible();
  if (!qs.length){ list.append(h("p", {class:"empty", text:role === "host" ? "No queues match. Select New queue to create one." : "No queues match your search."})); return; }
  qs.forEach(q => list.append(card(q)));
}

/* ---- Host: queue detail ---- */
function renderDetail(){
  const box = $("detail"); box.replaceChildren();
  const q = role === "host" && sel && qById(sel);
  box.hidden = !q;
  if (!q) return;
  const head = h("div", {class:"panel-head"}, h("h2", {text:q.name + ": people in line"}),
    h("div", {class:"acts"},
      h("button", {class:"btn", type:"button", text:"Call next", onclick:() => callNext(q)}),
      h("button", {class:"btn ghost", type:"button", text:"Close", onclick(){ sel = null; renderAll(); }})));
  const body = h("tbody");
  if (!q.people.length) body.append(h("tr", {}, h("td", {colspan:"4", class:"empty", text:"No one is in this queue yet. People can join from the Customer view."})));
  q.people.forEach(p => {
    const [label, cls] = STATUS[p.status];
    const acts = h("div", {class:"acts"});
    if (p.status === "offered") acts.append(
      h("button", {class:"btn ghost", type:"button", text:"Approve (demo)", "aria-label":"Approve for " + p.token, onclick:() => respond(q, p, true)}),
      h("button", {class:"btn ghost", type:"button", text:"Decline (demo)", "aria-label":"Decline for " + p.token, onclick:() => respond(q, p, false)}));
    acts.append(h("button", {class:"btn ghost", type:"button", text:"Remove", "aria-label":"Remove " + p.token, onclick:() => removePerson(q, p)}));
    body.append(h("tr", {class:p.me ? "me" : ""}, h("td", {text:p.token}), h("td", {text:p.name}), h("td", {}, pill(label, cls)), h("td", {class:"num"}, acts)));
  });
  box.append(head, h("div", {class:"table-wrap"}, h("table", {},
    h("thead", {}, h("tr", {}, h("th", {text:"Token"}), h("th", {text:"Name"}), h("th", {text:"Status"}), h("th", {class:"num", text:"Actions"}))), body)));
}

/* ---- Customer: my token ---- */
function renderMine(){
  const box = $("mine"); box.replaceChildren();
  const q = S.me && qById(S.me.qid);
  const p = q && q.people.find(x => x.token === S.me.token);
  if (S.me && !p){ S.me = null; save(); }          /* token no longer exists (removed by host) */
  box.hidden = role !== "customer" || !p;
  if (box.hidden) return;
  const n = ahead(q, p);
  const info = h("div", {class:"info"},
    h("span", {}, "Queue: ", h("b", {text:q.name})),
    h("span", {}, "Ahead of you: ", h("b", {text:String(n)})),
    h("span", {}, "Est. wait: ", h("b", {text:n * q.slot + " min"})));
  if (p.status === "offered"){
    box.append(h("div", {class:"mine"}, pill("Offer active", "warn"), h("h2", {text:"Your turn is here!"}),
      h("div", {class:"label", text:"The service provider has offered you a turn."}),
      h("div", {class:"token", text:p.token}),
      h("div", {class:"info"}, h("span", {}, "Duration: ", h("b", {text:q.slot + " min"}))),
      h("div", {class:"acts"},
        h("button", {class:"btn", type:"button", text:"Approve", onclick:() => respond(q, p, true)}),
        h("button", {class:"btn ghost", type:"button", text:"Decline", onclick:() => respond(q, p, false)})),
      h("p", {class:"note", text:"Respond before the offer expires."})));
  } else if (p.status === "booked"){
    box.append(h("div", {class:"mine"}, pill("Booked"), h("h2", {text:"Your turn is booked"}),
      h("div", {class:"token", text:p.token}),
      h("div", {class:"info"}, h("span", {}, "Queue: ", h("b", {text:q.name})), h("span", {}, "Duration: ", h("b", {text:q.slot + " min"}))),
      h("div", {class:"acts"}, h("button", {class:"btn ghost", type:"button", text:"Done", onclick:leave}))));
  } else {
    box.append(h("div", {class:"mine"}, pill("Waiting"), h("div", {class:"label", text:"Your token"}),
      h("div", {class:"token", text:p.token}), info,
      h("div", {class:"acts"}, h("button", {class:"btn ghost", type:"button", text:"Leave queue", onclick:leave})),
      h("p", {class:"note", text:"You will be notified when it is your turn."})));
  }
}

/* ---- Page ---- */
const COPY = {host:"Create and run your queues.", customer:"Find a service and join its queue."};
function renderAll(){ renderMine(); renderList(); renderDetail(); }
function setRole(r){
  role = r; lsSet(KEYS.role, r); say("");
  document.querySelectorAll(".roles button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.role === r)));
  $("sub").textContent = COPY[r];
  renderTools(); renderAll();
}

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".theme button").forEach(b => b.addEventListener("click", () => setTheme(b.dataset.theme)));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", syncTheme);
  document.querySelectorAll(".roles button").forEach(b => b.addEventListener("click", () => setRole(b.dataset.role)));
  $("nq-add").addEventListener("click", () => {
    const name = $("nq-name").value.trim();
    if (!name) return say("Enter a queue name.", true);
    addQueue(name, $("nq-cat").value, $("nq-slot").value);
    $("nq-name").value = ""; $("newq").hidden = true;
  });
  $("nq-name").addEventListener("keydown", e => { if (e.key === "Enter") $("nq-add").click(); });
  syncTheme(); setRole(role);
});