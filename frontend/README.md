# Q-TURN frontend

This is the existing static Q-TURN frontend connected to the deployed Worker API.

## Run locally

```bash
cp config.example.js config.js
python3 -m http.server 4173
```

Open `http://localhost:4173`. Put the public Supabase **anon key** in
`config.js`. Never use a service-role key in the browser.

## Deploy

Deploy the `frontend/` directory as a static site on Vercel or Cloudflare
Pages. After the final URL is known, set the Worker `CORS_ORIGIN` variable to
that exact origin, for example `https://q-turn.vercel.app`.

The organizer signs in at `login.html`, creates a queue from `dashboard.html`,
and calls the next student. A student signs in, opens `join.html`, enters the
queue ID, then approves or declines offers from `confirmation.html`.
