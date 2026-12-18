# Profiles, Analytics, and QR Sign-In Setup

This feature set requires a reviewed database migration before the application can use the new tables and columns. Nothing in this workspace has applied the migration or deployed the application.

## 1. Inspect and back up

1. Use a separate staging Supabase project first. Back up the target database and record the current authentication settings.
2. Open `profiles-analytics-qr.sql`. At the top are commented inspection queries for profile constraints and triggers, `auth.users` triggers, and profile/show RLS policies. Run those queries separately in the SQL Editor after removing their leading comment markers.
3. Check all existing signup triggers and their functions. This migration stops and rolls back if another `auth.users` INSERT trigger exists. Review and reconcile it manually before retrying; do not blindly remove a trigger. The old role constraint and signup trigger have previously broken signup.
4. Inspect the live `profiles` and `shows` schema, grants, existing data, extra `NOT NULL` columns, role values, status checks, and any triggers that alter profile fields. Reconcile incompatibilities before applying. Ensure the `supabase_realtime` publication exists and the migration role may alter it.
5. Review the SQL transaction and confirm the consequences of its role backfill and restrictive policies. Existing users without a profile become `artist` when they already own a show; otherwise they become `user`. Existing profile roles are preserved. New signups may request `user` or `artist`, never `admin`.

## 2. Apply in staging

1. In the staging project's SQL Editor, run the complete `profiles-analytics-qr.sql` file as an authorized database owner. It runs in a transaction; an error rolls back the migration.
2. Re-run it in staging to confirm idempotency against the actual schema. Verify the resulting triggers, constraints, grants, RLS policies, and publication membership.
3. Test new viewer and artist signups, email-confirmation behavior, existing account login, role-escalation attempts, creator ownership, show submission, admin moderation, schedule management, and Mux webhook delivery. Confirm the previous signup regression does not recur.
4. Denial now sets `status = 'denied'` and retains the show and Mux asset rather than deleting them. Confirm the retention and storage-cost implications with the owner before deployment.
5. Run the new app against the staging environment, never the production keys. Only after staging review and explicit production approval should the same inspection, backup, and migration process be repeated on production.

## 3. Add avatar presets

1. In Supabase Storage, create a **public** bucket named `avatar-presets`. Keep upload/delete permissions restricted to trusted administrators; public access applies only to image reads.
2. Upload appropriately licensed, optimized square images to that bucket. Copy their public URLs.
3. As a trusted database administrator, create entries in `public.avatar_presets`, for example:

```sql
insert into public.avatar_presets (label, image_url, category, sort_order)
values ('Example', 'https://YOUR_PROJECT.supabase.co/storage/v1/object/public/avatar-presets/example.png', 'General', 1);
```

4. Verify a signed-in user can see and select active presets and cannot write preset rows. Mark a preset inactive to hide it from new selections; existing profile URLs remain unchanged.

## 4. Validate analytics and QR login

- Run `npm run test:security`, `npm run lint`, and `npm run build` in `womstv/`. The isolated database test is not a substitute for testing the actual Supabase schema or RLS configuration.
- Sign in as two viewers, two artists, and an admin in staging. Confirm users only edit their own profiles, artists cannot publish/feature their own shows, and analytics do not reveal another artist's events.
- Watch a published Mux show through play, pause, buffering, seek, completion, and navigation away. Confirm heartbeat watch time excludes pauses and per-show/daily totals update. Anonymous viewing is gated; the external live-stream iframe is not instrumented.
- On a desktop, open `/login`; scan the generated code with an already signed-in phone or sign in on the phone and return to the approval page. Approve once, confirm the desktop receives an SSR session and returns to the requested internal route, and verify replay, expiry, refresh, and cross-origin requests fail.
- Ensure `NEXT_PUBLIC_APP_URL` is an HTTPS origin reachable by the phone and appropriate for the environment. The desktop and phone must target compatible app deployments and the same database. Enable Supabase email authentication and verify that the server-side magic-link token exchange works with the project's email confirmation and provider settings. Email-confirmation signup may take longer than the three-minute QR lifetime; a new QR code may be required. QR sign-in is disabled for MFA-enabled accounts because the generated session cannot inherit the phone's MFA assurance; those users must sign in directly.
- QR sessions use distinct high-entropy phone and desktop secrets, store only their hashes, and use an HTTP-only desktop cookie. QR rows are not readable by browser clients even though the table is in the Realtime publication; the UI uses server-side polling. The short-lived broker is the explicitly approved exception to the admin-only privileged-client rule.
- Rate limiting uses a database table and forwarded IP headers. Review trusted proxy headers, shared-IP limits, cleanup/retention for expired QR sessions and rate-limit rows, analytics retention, abuse prevention, and privacy requirements before production use. Client telemetry is not tamper-proof and must not be used for billing or fraud-sensitive decisions.
- Existing runtime dependency advisories were reported by `npm audit --omit=dev`, including a critical Next.js advisory. Review the applicable advisories and plan a compatible upgrade separately before production. Existing lint emits two image-optimization warnings in `app/admin/AdminQueue.js`.

## Changed files

Modified: `app/admin/actions.js`, `app/admin/page.js`, `app/artist/dashboard/page.js`, `app/artist/page.js`, `app/login/actions.js`, `app/login/page.js`, `app/shows/[id]/InteractivePlayer.js`, `app/submit/actions.js`, `components/Navbar.tsx`, `lib/supabase.ts`, `proxy.ts`, `package.json`, and `package-lock.json`.

Created: `app/api/analytics/event/route.ts`, `app/api/auth/qr/create/route.ts`, `app/api/auth/qr/status/route.ts`, `app/api/auth/qr/approve/route.ts`, `app/api/auth/qr/exchange/route.ts`, `app/login/layout.tsx`, `app/login/qr/page.tsx`, `app/profile/actions.ts`, `app/profile/page.tsx`, `components/AnalyticsPanel.tsx`, `components/AvatarPicker.tsx`, `components/Dashboard.module.css`, `components/Profile.module.css`, `components/ProfileForm.tsx`, `components/QrApproval.tsx`, `components/QrLoginPanel.module.css`, `components/QrLoginPanel.tsx`, `components/usePlaybackTelemetry.ts`, `lib/constants/artistTypes.ts`, `lib/supabase/qr-broker.ts`, `scripts/test-profiles-analytics-qr.mjs`, `scripts/test-qr-broker.mjs`, `supabase/profiles-analytics-qr.sql`, and this setup guide.

New packages: `qrcode.react` (application) and `@electric-sql/pglite` (development-only isolated PostgreSQL tests).