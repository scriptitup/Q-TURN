(() => {
  const cfg = window.QTURN_CONFIG || {};
  const API = (cfg.apiBaseUrl || "https://q-turn.roshanmallick2025.workers.dev").replace(/\/$/, "");
  const clientPromise = cfg.supabaseAnonKey && !cfg.supabaseAnonKey.includes("PASTE_")
    ? import("https://esm.sh/@supabase/supabase-js@2").then(({ createClient }) => createClient(cfg.supabaseUrl, cfg.supabaseAnonKey))
    : Promise.reject(new Error("Supabase client is not configured."));

  async function client() { return clientPromise; }
  async function session() { return (await (await client()).auth.getSession()).data.session; }
  async function request(path, options = {}) {
    const current = await session();
    const headers = { "content-type": "application/json", ...(options.headers || {}) };
    if (current?.access_token) headers.authorization = `Bearer ${current.access_token}`;
    const response = await fetch(`${API}${path}`, { ...options, headers });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || body.error || `Request failed (${response.status})`);
    return body;
  }
  window.QTURN_API = {
    API,
    client,
    session,
    request,
    signIn: async (email, password) => (await client()).auth.signInWithPassword({ email, password }),
    signUp: async (email, password) => (await client()).auth.signUp({ email, password }),
    signOut: async () => (await client()).auth.signOut(),
  };
})();
