import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const migration = await readFile(new URL("../supabase/profiles-analytics-qr.sql", import.meta.url), "utf8");
const database = new PGlite();
const artistId = "11111111-1111-4111-8111-111111111111";
const viewerId = "22222222-2222-4222-8222-222222222222";
const otherId = "33333333-3333-4333-8333-333333333333";
const adminId = "44444444-4444-4444-8444-444444444444";
const showId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const sessionId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function rejected(statement, pattern) {
  await assert.rejects(() => database.exec(statement), pattern);
}

async function asUser(userId) {
  await database.exec(`set role authenticated;
    select set_config('request.jwt.claim.sub', '${userId}', false);
    select set_config('request.jwt.claim.role', 'authenticated', false);`);
}

try {
  await database.exec(`
    create schema auth;
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create publication supabase_realtime;
    grant usage on schema auth to anon, authenticated, service_role;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create function auth.role() returns text language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.role', true), '') $$;
    create table public.profiles (id uuid primary key references auth.users(id),
      role text not null default 'artist' check (role in ('artist', 'admin')));
    create table public.shows (id uuid primary key, title text, artist_id uuid,
      genre text, status text not null default 'pending' check (status in ('pending', 'published')),
      is_featured boolean default false, featured boolean default false, is_approved boolean default false);
    alter table public.shows enable row level security;
    grant select, insert, update on public.shows to authenticated;
    create policy legacy_read on public.shows for select to authenticated using (true);
    create policy legacy_insert on public.shows for insert to authenticated with check (true);
    create policy legacy_update on public.shows for update to authenticated using (true) with check (true);
    insert into auth.users (id) values ('${artistId}'), ('${viewerId}'), ('${otherId}'), ('${adminId}');
    insert into public.profiles (id, role) values ('${artistId}', 'artist'), ('${adminId}', 'admin');
  `);

  await database.exec(migration);
  await database.exec(migration);
  console.log("PASS migration executes twice");

  await database.exec(`select set_config('request.jwt.claim.role', 'anon', false);
    insert into auth.users (id, raw_user_meta_data)
    values ('55555555-5555-4555-8555-555555555555', '{"role":"artist"}'),
      ('66666666-6666-4666-8666-666666666666', '{"role":"admin"}');`);
  const signups = await database.query("select role from public.profiles where id in ('55555555-5555-4555-8555-555555555555', '66666666-6666-4666-8666-666666666666') order by id");
  assert.deepEqual(signups.rows.map((row) => row.role), ["artist", "user"]);
  console.log("PASS signup permits artist but never self-selects admin");

  await asUser(artistId);
  await database.exec(`update public.profiles set display_name = 'Artist' where id = '${artistId}'`);
  await rejected(`update public.profiles set role = 'admin' where id = '${artistId}'`, /editable profile fields/);
  await rejected(`delete from public.profiles where id = '${artistId}'`, /permission denied/);
  await rejected(`insert into public.shows (id, artist_id, status) values ('${showId}', '${artistId}', 'published')`, /cannot publish or feature/i);
  await database.exec(`insert into public.shows (id, title, artist_id, status) values ('${showId}', 'Test', '${artistId}', 'pending')`);
  await rejected(`update public.shows set status = 'published' where id = '${showId}'`, /cannot change moderation/i);
  await rejected(`insert into public.avatar_presets (label, image_url) values ('test', 'https://example.test/test.png')`, /row-level security/);
  await rejected("select * from public.qr_login_sessions", /permission denied/);
  await rejected("select * from public.video_playback_events", /permission denied/);
  await asUser(otherId);
  assert.equal((await database.query(`select id from public.shows where id = '${showId}'`)).rows.length, 0);
  assert.equal((await database.query(`update public.shows set title = 'Unauthorized' where id = '${showId}' returning id`)).rows.length, 0);
  assert.equal((await database.query(`select id from public.profiles where id = '${artistId}'`)).rows.length, 0);
  console.log("PASS profile escalation, moderation, avatar writes and private tables are protected");

  await database.exec(`reset role; update public.shows set status = 'published' where id = '${showId}'`);
  await asUser(viewerId);
  await rejected(`insert into public.shows (id, artist_id, status) values (gen_random_uuid(), '${viewerId}', 'pending')`, /row-level security/);
  await rejected(`insert into public.video_playback_events (show_id, artist_id, viewer_id, session_id, event_type)
    values ('${showId}', '${otherId}', '${viewerId}', '${sessionId}', 'play')`, /row-level security/);
  await database.exec(`insert into public.video_playback_events (show_id, artist_id, viewer_id, session_id, event_type, watch_seconds)
    values ('${showId}', '${artistId}', '${viewerId}', '${sessionId}', 'play', 0),
      ('${showId}', '${artistId}', '${viewerId}', '${sessionId}', 'heartbeat', 20),
      ('${showId}', '${artistId}', '${viewerId}', '${sessionId}', 'ended', 5)`);
  await rejected(`select * from public.wom_video_metrics('${artistId}')`, /Not authorized/);
  await asUser(artistId);
  const metrics = await database.query(`select * from public.wom_video_metrics('${artistId}')`);
  assert.equal(Number(metrics.rows[0].views), 1);
  assert.equal(Number(metrics.rows[0].watch_seconds), 25);
  assert.equal(Number(metrics.rows[0].completion_rate), 100);
  await rejected(`select * from public.wom_video_metrics('${otherId}')`, /Not authorized/);
  await asUser(adminId);
  const adminMetrics = await database.query("select * from public.wom_video_metrics(null)");
  assert.equal(Number(adminMetrics.rows[0].views), 1);
  console.log("PASS telemetry ownership and artist/admin analytics isolation");

  await database.exec("reset role");
  const limits = [];
  for (let count = 0; count < 3; count += 1) {
    const result = await database.query("select public.wom_qr_rate_limit('test', 2, 60) as allowed");
    limits.push(result.rows[0].allowed);
  }
  assert.deepEqual(limits, [true, true, false]);
  await database.exec("create function public.legacy_signup() returns trigger language plpgsql as 'begin return new; end'; create trigger legacy_signup after insert on auth.users for each row execute function public.legacy_signup()");
  await rejected(migration, /Existing auth.users INSERT trigger found/);
  console.log("PASS QR rate limit and unknown signup trigger guard");
} finally {
  await database.close();
}