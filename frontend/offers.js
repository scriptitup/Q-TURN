(() => {
  'use strict';

  // ---- Config -------------------------------------------------------------
  // No backend contract is defined yet. Set USE_MOCK = false and fill in the
  // two endpoints below once the Worker API exists.
  const USE_MOCK = true;
  const API = {
    getOffer: '/api/offer/current',          // GET  -> offer object (see shape below)
    respond:  '/api/offer/respond'           // POST -> { action: 'approve' | 'decline' }
  };
  // Offer shape used by this page:
  // { token, date (ISO string), durationMin, expiresAt (ISO string), provider? }

  // ---- Elements -----------------------------------------------------------
  const $ = (id) => document.getElementById(id);
  const card = $('offer'), badge = $('badge'), title = $('offer-title'), sub = $('offer-sub');
  const details = $('details'), actions = $('actions'), note = $('note');
  const countdownEl = $('countdown'), errorEl = $('error');
  const approveBtn = $('approve'), declineBtn = $('decline');

  let offer = null, timerId = null;

  // ---- Data layer ---------------------------------------------------------
  async function fetchOffer() {
    if (USE_MOCK) {
      return {
        token: 'A-001',
        date: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
        durationMin: 10,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString()
      };
    }
    const res = await fetch(API.getOffer, { credentials: 'include' });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('Could not load your offer.');
    return res.json();
  }

  async function sendResponse(action) {
    if (USE_MOCK) { await new Promise(r => setTimeout(r, 500)); return; }
    const res = await fetch(API.respond, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action })
    });
    if (!res.ok) throw new Error('Something went wrong. Please try again.');
  }

  // ---- Rendering ----------------------------------------------------------
  const ICONS = {
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    cross: '<path d="M6 6l12 12M18 6L6 18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'
  };

  function setState(state, o) {
    card.dataset.state = state;
    const icon = card.querySelector('#icon svg');
    const view = {
      active:   { badge: 'Offer active', icon: 'check', title: 'Your turn is here!',
                  sub: 'The service provider has offered you an appointment.' },
      booked:   { badge: 'Booked', icon: 'check', title: 'Appointment booked',
                  sub: 'Show your token when you arrive.' },
      declined: { badge: 'Declined', icon: 'cross', title: 'Offer declined',
                  sub: 'Your offer has gone to the next person in line.' },
      expired:  { badge: 'Expired', icon: 'clock', title: 'Offer expired',
                  sub: 'You did not respond in time, so the offer moved to the next person.' },
      none:     { badge: 'No offer', icon: 'clock', title: 'No offer right now',
                  sub: 'Stay in the queue. You will be notified when it is your turn.' },
      error:    { badge: 'Error', icon: 'cross', title: 'Could not load your offer',
                  sub: 'Check your connection and refresh the page.' }
    }[state];

    badge.textContent = view.badge;
    title.textContent = view.title;
    sub.textContent = view.sub;
    icon.innerHTML = ICONS[view.icon];

    const showDetails = o && (state === 'active' || state === 'booked');
    details.hidden = !showDetails;
    actions.hidden = state !== 'active';
    note.hidden = state !== 'active';
    if (showDetails) fillDetails(o);
  }

  function fillDetails(o) {
    $('d-token').textContent = o.token;
    $('d-date').textContent = dayLabel(new Date(o.date));
    $('d-duration').textContent = o.durationMin + ' min';
  }

  function dayLabel(d) {
    const startOf = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
    const diff = Math.round((startOf(d) - startOf(new Date())) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  // ---- Countdown ----------------------------------------------------------
  function startCountdown() {
    stopCountdown();
    const tick = () => {
      const left = new Date(offer.expiresAt) - Date.now();
      if (left <= 0) { stopCountdown(); setState('expired', offer); return; }
      const s = Math.floor(left / 1000);
      countdownEl.textContent =
        String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
      note.classList.toggle('urgent', s < 60);
    };
    tick();
    timerId = setInterval(tick, 1000);
  }
  function stopCountdown() { clearInterval(timerId); timerId = null; }

  // ---- Actions ------------------------------------------------------------
  async function respond(action) {
    errorEl.hidden = true;
    approveBtn.disabled = declineBtn.disabled = true;
    try {
      await sendResponse(action);
      stopCountdown();
      setState(action === 'approve' ? 'booked' : 'declined', offer);
    } catch (e) {
      errorEl.textContent = e.message;
      errorEl.hidden = false;
      approveBtn.disabled = declineBtn.disabled = false;
    }
  }

  approveBtn.addEventListener('click', () => respond('approve'));
  declineBtn.addEventListener('click', () => {
    if (window.confirm('Decline this offer? It will go to the next person in line.')) respond('decline');
  });

  // ---- Theme toggle -------------------------------------------------------
  const toggle = $('theme-toggle');
  try {
    const saved = localStorage.getItem('qturn-theme');
    if (saved === 'light' || saved === 'dark') document.documentElement.dataset.theme = saved;
  } catch (e) {}
  function syncToggle() {
    const dark = document.documentElement.dataset.theme === 'dark';
    toggle.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
  }
  toggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('qturn-theme', next); } catch (e) {}
    syncToggle();
  });
  syncToggle();

  // ---- Init ---------------------------------------------------------------
  (async () => {
    try {
      offer = await fetchOffer();
      if (!offer) return setState('none');
      if (new Date(offer.expiresAt) <= Date.now()) return setState('expired', offer);
      setState('active', offer);
      startCountdown();
    } catch (e) {
      setState('error');
    }
  })();
})();