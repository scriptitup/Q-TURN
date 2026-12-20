(() => {
  let signup = false;
  const $ = (id) => document.getElementById(id);
  const message = (text, ok = false) => { $("message").textContent = text; $("message").style.color = ok ? "#39715d" : "#a34d35"; };
  $("switch").addEventListener("click", () => {
    signup = !signup; $("title").textContent = signup ? "Create an account" : "Sign in";
    $("subtitle").textContent = signup ? "Create your college account to join or run a queue." : "Join a queue or manage your fee counter.";
    $("submit").textContent = signup ? "Create account" : "Sign in";
    $("switch").textContent = signup ? "Already have an account? Sign in" : "New here? Create an account";
    message("");
  });
  $("login-form").addEventListener("submit", async (event) => {
    event.preventDefault(); $("submit").disabled = true; message("");
    try {
      const result = signup ? await QTURN_API.signUp($("email").value.trim(), $("password").value) : await QTURN_API.signIn($("email").value.trim(), $("password").value);
      if (result.error) throw result.error;
      if (signup && !result.data.session) { message("Account created. Check your email, then sign in.", true); return; }
      const next = new URLSearchParams(location.search).get("next");
      location.href = next || "dashboard.html";
    } catch (error) { message(error.message || "Unable to sign in."); }
    finally { $("submit").disabled = false; }
  });
})();
