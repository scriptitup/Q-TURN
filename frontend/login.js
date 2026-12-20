(() => {
  try {
    const saved = localStorage.getItem("qturn-theme");
    if (saved === "light" || saved === "dark") document.documentElement.setAttribute("data-theme", saved);
  } catch {}
  let signup = false;
  const $ = (id) => document.getElementById(id);
  const message = (text, ok = false) => { $("message").textContent = text; $("message").style.color = ok ? "#39715d" : "#a34d35"; };
  const setMode = (isSignup) => {
    signup = isSignup; $("title").textContent = signup ? "Create an account" : "Sign in";
    $("subtitle").textContent = signup ? "Create your college account to join or run a queue." : "Join a queue or manage your fee counter.";
    $("submit").textContent = signup ? "Create account" : "Sign in";
    $("switch").textContent = signup ? "Already have an account? Sign in" : "New here? Create an account";
  };
  $("switch").addEventListener("click", () => {
    setMode(!signup);
    message("");
  });
  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault(); $("submit").disabled = true; message("");
    try {
      const result = signup ? await QTURN_API.signUp($("email").value.trim(), $("password").value) : await QTURN_API.signIn($("email").value.trim(), $("password").value);
      if (result.error) throw result.error;
      if (signup && !result.data.session) { message("Account created. Check your email, then sign in.", true); return; }
      const requestedNext = new URLSearchParams(location.search).get("next");
      const allowedNext = new Set([
        "dashboard.html", "dashboard.html#queues", "join.html", "settings.html", "confirmation.html",
      ]);
      location.href = allowedNext.has(requestedNext) ? requestedNext : "dashboard.html";
    } catch (error) {
      const text = error.message || "Unable to sign in.";
      if (signup && /only request this after|rate limit|too many/i.test(text)) {
        setMode(false);
        message("Sign-up is temporarily rate-limited by Supabase. If this account already exists, sign in now; otherwise wait and try again.");
      } else message(text);
    }
    finally { $("submit").disabled = false; }
  });
})();
