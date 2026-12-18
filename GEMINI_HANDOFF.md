# Word of Mouth Streaming: Gemini Handoff

Snapshot: 2026-12-06. Read `AGENTS.md` before changing the project. Its Next.js instructions require consulting the relevant guides under `node_modules/next/dist/docs/`.

## Product and stack

Word of Mouth Streaming is a creator-focused streaming site for independent shows, comedy, music, and local culture. It has a public catalog, live stream, artist submissions, and an admin review workflow.

- Production: https://www.wordofmouthstreaming.com
- Application: Next.js 16 App Router, React 19, JavaScript and TypeScript, CSS, Vercel.
- Data and identity: Supabase Postgres, Auth, Storage, and an Edge Function.
- Video: Mux Direct Upload, video processing, playback, static MP4 renditions, and signed webhooks.
- The live stream is an external Connect to Your City iframe, not a Mux live stream.
- `shopify-theme/` is a separate, untracked Shopify theme prototype; it is not the deployed Next.js app and does not migrate Supabase data or configure subscriptions.

## Main paths

| Path | Purpose |
| --- | --- |
| `app/page.tsx`, `components/SiteIntro.tsx`, `public/wom-intro.mp4` | Homepage and short full-screen intro. The intro is muted, plays once per browser tab, respects reduced motion, and dismisses on completion or playback failure. |
| `app/shows/`, `app/shows/[id]/` | Public catalog, show pages, metadata, and Mux playback. |
| `app/live/`, `app/schedule/` | External live player and programming guide. |
| `app/login/`, `app/artist/`, `app/submit/` | Artist authentication, dashboard, and direct video submission. `/artist/submit` redirects to `/submit`. |
| `app/admin/`, `app/admin/schedule/` | Admin login, screening queue, show publishing/denial, featuring, posters, and schedule management. |
| `app/admin/download/[id]/route.js` | Admin-only MP4 download; tries `highest.mp4`, then legacy renditions. |
| `lib/supabase.ts`, `lib/supabase/` | Public content queries, SSR cookie client, authorization, and server-only privileged client. |
| `supabase/` | SQL setup and the `mux-webhook` Edge Function. |

Some homepage content and plan calls to action are placeholders; public data functions also use fallback content when data is missing. Do not assume subscription billing or every displayed feature is implemented.

## Video submission flow

1. A signed-in artist selects a video and enters show details at `/submit`.
2. `app/submit/actions.js` inserts a pending `shows` row and creates a Mux direct-upload URL. The browser uploads the video directly to Mux; the file does not pass through a Next.js Server Action.
3. The row initially stores the Mux upload ID in `mux_asset_id`. The separately deployed Supabase function `supabase/functions/mux-webhook/index.ts` verifies the Mux signature and handles `video.asset.created` and `video.asset.ready`, replacing the upload ID with the asset ID and setting `mux_playback_id`.
4. An admin reviews the submission at `/admin`, then approves it by setting `status` to `published`, or denies it. Admin actions use a privileged Supabase client after checking `profiles.role`.
5. Uploads request `static_renditions: [{ resolution: "highest" }]`. Do not reintroduce deprecated `mp4_support: "standard"`: Mux rejected it for basic assets. MP4 renditions may become ready after streaming playback.

Production previously displayed React error #441 because the server action threw a Mux error. Production hides server exception details; inspect Vercel runtime logs and the Supabase/Mux webhook delivery logs rather than treating #441 as the underlying cause. The action now returns safe messages for expected failures. A test upload succeeded on preview, and a later submission received its playback ID automatically after the webhook fix. The admin download handler was tested against a real Mux rendition and with mocked authorization and legacy cases; a full production browser download test has not been confirmed.

## Supabase and security

- `shows` includes `artist_id`, `status`, `is_featured`, `mux_asset_id`, `mux_playback_id`, `genre`, and `poster_url`. The actual cast column is `cast_member`, not `cast`; check the live schema before applying older SQL.
- `profiles` has `id` and `role`; the existing role constraint permits `artist` and `admin`, not `user`. A previous signup trigger inserting `user` broke account creation. Do not recreate it without checking the real schema and signup behavior.
- `schedule_entries` supports the admin programming guide. Its schema was confirmed available before the latest production deployment. See `supabase/schedule-updates.sql`.
- `lib/supabase/server.js` is the cookie-aware SSR client; both artist and admin login actions use it. `lib/supabase/auth.js` checks the current user and admin role. `lib/supabase/admin.js` bypasses RLS and must remain server-only.
- Review RLS and authorization before changing moderation: the SQL in `supabase/pipeline-updates.sql` permits creators to update their own show rows, so assess whether privileged columns such as `status` and `is_featured` are sufficiently protected. Treat SQL files as historical setup, not guaranteed descriptions of the current live database.
- Mux playback IDs are public in this flow. The download route requires an admin session, but a public Mux playback URL is not a private access-control mechanism.

## Configuration and operations

Run commands from the `womstv/` directory:

```bash
npm install
npm run dev -- --port 3000
npm run build
npm run lint
```

Next.js uses `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (or, for some public queries, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`), `SUPABASE_SECRET_KEY` or the legacy `SUPABASE_SERVICE_ROLE_KEY`, `MUX_TOKEN_ID`, `MUX_TOKEN_SECRET`, and `NEXT_PUBLIC_APP_URL`. The latter controls Mux upload CORS and site metadata, so verify it for each deployment origin. The Edge Function uses Supabase-provided `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, plus `MUX_WEBHOOK_SIGNATURE_SECRET` matching the configured Mux endpoint. Never put secrets in documentation, commits, or client bundles.

Vercel builds production from GitHub `main`; preview builds come from other branches. Production commit `4be1abf` was deployed successfully on 2026-12-06. The active local branch at handoff is `preview/upload-error-diagnostics`; local `main` may be behind `origin/main`. The current workspace has untracked `.claude/`, `shopify-products.csv`, and `shopify-theme/`; preserve them and do not assume they belong in an app release. Ask before committing, pushing, changing production, or overwriting existing user work.

The Mux webhook is deployed separately from Vercel. With an authenticated Supabase CLI, run from `womstv/`:

```bash
npx --yes supabase functions deploy mux-webhook --remote=gjmwmafwwdpdezionrhd --no-verify-jwt --use-api
```

The function must accept Mux's unauthenticated HTTP request at the gateway and validate the Mux signature itself. Do not disable signature verification. Deploying this function affects the shared production Supabase project; obtain authorization first.

## Known follow-ups

- Run a fresh end-to-end production submission, wait for the webhook, verify playback and review status, then test the admin MP4 download in a browser.
- Confirm the production Mux webhook signing secret and origin settings if delivery or browser uploads fail; check delivery logs before changing credentials.
- Review moderation/RLS protections, upload failure cleanup, and the behavior of the artist dashboard's status labels before relying on them as a complete publishing audit.
- Avoid treating the older `DEPLOYMENT.md` as authoritative for the webhook URL or current architecture; check the deployed service and code first.