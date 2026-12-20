const $ = (id) => document.getElementById(id);
let offerId = null;
let loading = false;
let responding = false;

function setMessage(text, kind = "") {
  const message = $("confirmation-message");
  message.textContent = text;
  message.className = `dashboard-status ${kind}`;
}

function showResponseButtons(show) {
  $("approve-offer").hidden = !show;
  $("decline-offer").hidden = !show;
  $("approve-offer").disabled = responding;
  $("decline-offer").disabled = responding;
}

async function loadConfirmation() {
  if (loading) return;
  loading = true;
  const queueId = new URLSearchParams(location.search).get("queue")
    || localStorage.getItem("qturn-student-queue-id");

  if (!queueId) {
    $("confirmation-queue").textContent = "";
    $("confirmation-token").textContent = "–";
    $("confirmation-state").textContent = "Not in a queue";
    $("confirmation-expiry").textContent = "–";
    offerId = null;
    showResponseButtons(false);
    setMessage("Join a queue first. Any offer for your turn will appear here.");
    loading = false;
    return;
  }

  try {
    const data = await QTURN_API.request(`/queues/${encodeURIComponent(queueId)}/status`);
    const { queue, entry, offer } = data;
    $("confirmation-queue").textContent = `${queue.name} · ${queue.service_name}`;
    $("confirmation-token").textContent = `#${entry.queue_number}`;
    $("confirmation-expiry").textContent = offer?.expires_at
      ? new Date(offer.expires_at).toLocaleString()
      : "–";
    offerId = offer?.id || null;

    const isPending = offer?.status === "pending"
      && entry.status === "offered"
      && Date.parse(offer.expires_at) > Date.now();
    $("confirmation-state").textContent = isPending
      ? "Offer pending"
      : (offer?.status || entry.status).replaceAll("_", " ");
    showResponseButtons(isPending);

    if (isPending) {
      setMessage("Your turn is ready. Approve to confirm it, or decline to leave this turn.");
    } else if (offer?.status === "pending" && entry.status === "offered") {
      setMessage("This offer has expired. Refreshing status will show the next update.", "bad");
    } else if (offer?.status === "approved") {
      setMessage("You approved your turn. Your appointment is confirmed.", "ok");
    } else if (offer?.status === "declined") {
      setMessage("You declined this offer.");
    } else {
      setMessage("No pending offer yet. This page checks for updates automatically.");
    }
  } catch (error) {
    offerId = null;
    showResponseButtons(false);
    setMessage(error.message || "Unable to load your confirmation.", "bad");
  } finally {
    loading = false;
  }
}

async function respond(decision) {
  if (!offerId || responding) return;
  responding = true;
  showResponseButtons(true);
  setMessage("Submitting your response…");
  try {
    await QTURN_API.request(`/offers/${encodeURIComponent(offerId)}/${decision}`, { method: "POST" });
    await loadConfirmation();
  } catch (error) {
    await loadConfirmation();
    setMessage(error.message || "Unable to submit your response.", "bad");
  } finally {
    responding = false;
    $("approve-offer").disabled = false;
    $("decline-offer").disabled = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  try {
    const theme = localStorage.getItem("qturn-theme");
    if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
  } catch {}

  $("refresh-confirmation").addEventListener("click", loadConfirmation);
  $("approve-offer").addEventListener("click", () => respond("approve"));
  $("decline-offer").addEventListener("click", () => respond("decline"));
  loadConfirmation();
  window.setInterval(() => {
    if (!document.hidden && !responding) loadConfirmation();
  }, 10000);
});
