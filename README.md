# MPlace Live

An original, Kahoot-inspired party-game interface for classmates, built with React, TypeScript and Vite.

## Current scope

- Responsive home screen, join form, game selection and original SVG game artwork.
- Local **preview** modes for Quiz Show, Closest Wins and The Impostor.
- Game Studio with JSON validation and locally saved game packs.
- A universal **Create with your AI** instruction prompt for external chat assistants (no AI API integrated).
- No emojis, generated artwork, or music.

**Live-room backend:** Implemented through the isolated Supabase `mplace-live` Edge Function and `mplace_live_*` tables. A deployed database migration, Edge Function and Vercel environment variables are required before real rooms work. Rooms expire after four hours. State refreshes every 1.7 seconds; it is not a low-latency WebSocket channel.

## Development

```bash
npm install
npm run dev
npm run build
```

## Next phase

Implement a secure hosted room service and realtime game state. Validate host permissions and scoring server-side, send secret information only to authorised clients, and add proper multiplayer integration tests. Use environmental configuration for backend credentials; do not commit secrets.

## Attribution

Independent product inspired by the usability of multiplayer quiz platforms. Not affiliated with Kahoot.

## Production configuration

Apply `supabase/migrations/20261226000000_mplace_live_rooms.sql` to the Supabase project named `asnb.engine`. Deploy `supabase/functions/mplace-live/index.ts` as an Edge Function named `mplace-live` with `verify_jwt=false`; authentication is enforced by high-entropy room tokens in the function, not Supabase login. This function uses its server-side Supabase service-role environment variable; never put that key in the frontend.

Set these Vercel build-time variables (production and preview):

- `VITE_SUPABASE_URL` — Supabase project URL.
- `VITE_SUPABASE_PUBLISHABLE_KEY` — the project's publishable key, **not** its service-role key.

All public tables enable RLS and grant no direct anonymous access. A dedicated service Edge Function performs room operations and strips secret answers from live player state until reveal. The host controls round progression. One answer per player per round is enforced with a database constraint, and score calculation is performed by a database trigger.

Test with two browser sessions: create room; join with PIN; start; answer; reveal; next; finish. Because the project currently has a PostgreSQL authentication failure, deployment and live tests may remain blocked until that is resolved.
