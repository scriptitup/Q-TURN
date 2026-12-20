# Q-TURN frontend

This is a dependency-light static frontend for the deployed Worker API.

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

The organizer creates an organization and queue from the organizer desk. The
student uses the queue ID shown by the organizer to join and receive offers.
