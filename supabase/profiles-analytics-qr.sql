-- Inspect the live database and take a backup before applying this migration.
-- Run the following separately in the Supabase SQL Editor and review the results:
-- SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
-- WHERE conrelid = 'public.profiles'::regclass;
-- SELECT tgname, pg_get_triggerdef(oid) FROM pg_trigger
-- WHERE tgrelid IN ('public.profiles'::regclass, 'auth.users'::regclass)
--   AND NOT tgisinternal;
-- SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
-- FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('profiles', 'shows');
-- Resolve any existing auth.users INSERT triggers before running this file.
-- This transaction deliberately stops if an unfamiliar signup trigger remains.

begin;

alter table public.profiles
  add column if not exists display_name text,
  add column if not exists avatar_url text,
  add column if not exists bio text,
  add column if not exists artist_type text,
  add column if not exists created_at timestamptz default now();

do $$
declare
  role_column smallint;
  role_constraint record;
begin
  select attnum into role_column from pg_attribute
  where attrelid = 'public.profiles'::regclass and attname = 'role' and not attisdropped;
  if role_column is null then
    raise exception 'profiles.role is missing; inspect the live schema before migrating';
  end if;

  for role_constraint in
    select conname, conkey from pg_constraint
    where conrelid = 'public.profiles'::regclass and contype = 'c'
      and conkey @> array[role_column]
  loop
    if cardinality(role_constraint.conkey) <> 1 then
      raise exception 'Constraint % also references other columns; inspect it manually', role_constraint.conname;
    end if;
    execute format('alter table public.profiles drop constraint %I', role_constraint.conname);
  end loop;

  if exists (select 1 from public.profiles where role is null or role not in ('user', 'artist', 'admin')) then
    raise exception 'Unexpected profile roles exist; inspect and reconcile them before migrating';
  end if;
end $$;

alter table public.profiles alter column role set default 'user';
alter table public.profiles alter column role set not null;
alter table public.profiles add constraint profiles_role_check check (role in ('user', 'artist', 'admin'));

create or replace function public.wom_is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin');
$$;
revoke all on function public.wom_is_admin() from public, anon;
grant execute on function public.wom_is_admin() to authenticated, service_role;

create or replace function public.wom_is_artist()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()) and role in ('artist', 'admin'));
$$;
revoke all on function public.wom_is_artist() from public, anon;
grant execute on function public.wom_is_artist() to authenticated, service_role;

create or replace function public.wom_guard_profile()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin')
    or (select auth.role()) = 'service_role'
    or ((select auth.uid()) is not null and public.wom_is_admin()) then
    return new;
  end if;

  if (select auth.uid()) is null or new.id is distinct from (select auth.uid()) then
    raise exception 'Cannot modify another user profile';
  end if;

  if tg_op = 'INSERT' then
    if new.role <> 'user' then raise exception 'Cannot assign a privileged role'; end if;
  elsif (to_jsonb(new) - array['display_name', 'avatar_url', 'bio', 'artist_type'])
      is distinct from (to_jsonb(old) - array['display_name', 'avatar_url', 'bio', 'artist_type']) then
    raise exception 'Only editable profile fields may be changed';
  end if;
  return new;
end $$;

drop trigger if exists wom_guard_profile on public.profiles;
create trigger wom_guard_profile before insert or update on public.profiles
  for each row execute function public.wom_guard_profile();

alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
grant select, update on public.profiles to authenticated;
drop policy if exists wom_profiles_read_own on public.profiles;
create policy wom_profiles_read_own on public.profiles for select to authenticated
  using (id = (select auth.uid()));
drop policy if exists wom_profiles_read_restrict on public.profiles;
create policy wom_profiles_read_restrict on public.profiles as restrictive for select to authenticated
  using (id = (select auth.uid()) or (select public.wom_is_admin()));
drop policy if exists wom_profiles_update_own on public.profiles;
create policy wom_profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
drop policy if exists wom_profiles_update_restrict on public.profiles;
create policy wom_profiles_update_restrict on public.profiles as restrictive for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
begin
  if exists (
    select 1 from pg_trigger where tgrelid = 'auth.users'::regclass
      and not tgisinternal and (tgtype & 4) = 4 and tgname <> 'wom_create_profile_on_signup'
  ) then
    raise exception 'Existing auth.users INSERT trigger found; inspect and resolve it before migration';
  end if;
end $$;

create or replace function public.wom_create_signup_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, role)
  values (new.id, case when new.raw_user_meta_data ->> 'role' = 'artist' then 'artist' else 'user' end)
  on conflict (id) do nothing;
  return new;
end $$;
revoke all on function public.wom_create_signup_profile() from public, anon, authenticated;
drop trigger if exists wom_create_profile_on_signup on auth.users;
create trigger wom_create_profile_on_signup after insert on auth.users
  for each row execute function public.wom_create_signup_profile();

insert into public.profiles (id, role)
select users.id, case when exists (select 1 from public.shows where artist_id = users.id)
  then 'artist' else 'user' end
from auth.users as users
on conflict (id) do nothing;

-- Preserve existing status checks while allowing a retained denied submission.
do $$
declare
  status_column smallint;
  status_constraint record;
  allows_denied boolean;
begin
  select attnum into status_column from pg_attribute
  where attrelid = 'public.shows'::regclass and attname = 'status' and not attisdropped;
  if status_column is null then raise exception 'shows.status is missing; inspect the schema first'; end if;
  for status_constraint in
    select conname, conkey, pg_get_expr(conbin, conrelid) as expression from pg_constraint
    where conrelid = 'public.shows'::regclass and contype = 'c'
      and conkey @> array[status_column]
  loop
    if cardinality(status_constraint.conkey) <> 1 then
      raise exception 'Constraint % also references other columns; inspect it manually', status_constraint.conname;
    end if;
    execute format('select (%s) from (select %L::text as status) as probe', status_constraint.expression, 'denied') into allows_denied;
    if allows_denied is false then
      execute format('alter table public.shows drop constraint %I', status_constraint.conname);
      execute format('alter table public.shows add constraint %I check ((%s) or status = %L)',
        status_constraint.conname, status_constraint.expression, 'denied');
    end if;
  end loop;
end $$;

create or replace function public.wom_guard_show_moderation()
returns trigger language plpgsql security invoker set search_path = ''
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'supabase_auth_admin')
    or (select auth.role()) = 'service_role'
    or ((select auth.uid()) is not null and public.wom_is_admin()) then
    return new;
  end if;
  if (select auth.uid()) is null or new.artist_id is distinct from (select auth.uid()) then
    raise exception 'Cannot modify another artist submission';
  end if;
  if tg_op = 'INSERT' then
    if new.status is distinct from 'pending' or coalesce(new.is_featured, false)
      or coalesce((to_jsonb(new) ->> 'is_approved')::boolean, false)
      or coalesce((to_jsonb(new) ->> 'featured')::boolean, false) then
      raise exception 'Creators cannot publish or feature submissions';
    end if;
  elsif new.artist_id is distinct from old.artist_id
    or new.status is distinct from old.status
    or new.is_featured is distinct from old.is_featured
    or (to_jsonb(new) -> 'is_approved') is distinct from (to_jsonb(old) -> 'is_approved')
    or (to_jsonb(new) -> 'featured') is distinct from (to_jsonb(old) -> 'featured') then
    raise exception 'Creators cannot change moderation fields';
  end if;
  return new;
end $$;

drop trigger if exists wom_guard_show_moderation on public.shows;
create trigger wom_guard_show_moderation before insert or update on public.shows
  for each row execute function public.wom_guard_show_moderation();

alter table public.shows enable row level security;
revoke insert, update, delete on public.shows from public, anon;
grant select on public.shows to anon, authenticated;
grant insert, update, delete on public.shows to authenticated;
drop policy if exists wom_shows_read on public.shows;
create policy wom_shows_read on public.shows for select to anon, authenticated
  using (status = 'published' or artist_id = (select auth.uid()));
drop policy if exists wom_shows_read_public_restrict on public.shows;
create policy wom_shows_read_public_restrict on public.shows as restrictive for select to anon
  using (status = 'published');
drop policy if exists wom_shows_read_user_restrict on public.shows;
create policy wom_shows_read_user_restrict on public.shows as restrictive for select to authenticated
  using (status = 'published' or artist_id = (select auth.uid()) or (select public.wom_is_admin()));
drop policy if exists wom_shows_insert on public.shows;
create policy wom_shows_insert on public.shows for insert to authenticated
  with check (artist_id = (select auth.uid()) and status = 'pending' and (select public.wom_is_artist()));
drop policy if exists wom_shows_insert_restrict on public.shows;
create policy wom_shows_insert_restrict on public.shows as restrictive for insert to authenticated
  with check (artist_id = (select auth.uid()) and status = 'pending' and (select public.wom_is_artist()));
drop policy if exists wom_shows_update on public.shows;
create policy wom_shows_update on public.shows for update to authenticated
  using (artist_id = (select auth.uid())) with check (artist_id = (select auth.uid()));
drop policy if exists wom_shows_update_restrict on public.shows;
create policy wom_shows_update_restrict on public.shows as restrictive for update to authenticated
  using (artist_id = (select auth.uid()) or (select public.wom_is_admin()))
  with check (artist_id = (select auth.uid()) or (select public.wom_is_admin()));
drop policy if exists wom_shows_delete on public.shows;
create policy wom_shows_delete on public.shows for delete to authenticated
  using (artist_id = (select auth.uid()) and status in ('pending', 'denied'));
drop policy if exists wom_shows_delete_restrict on public.shows;
create policy wom_shows_delete_restrict on public.shows as restrictive for delete to authenticated
  using ((artist_id = (select auth.uid()) and status in ('pending', 'denied')) or (select public.wom_is_admin()));

-- Upload approved images to a public Storage bucket named avatar-presets.
-- Create the bucket in the Supabase Dashboard; manage its write policies separately.
-- insert into storage.buckets (id, name, public) values ('avatar-presets', 'avatar-presets', true)
-- on conflict (id) do nothing;

create table if not exists public.avatar_presets (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  image_url text not null,
  category text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
alter table public.avatar_presets enable row level security;
revoke all on public.avatar_presets from public, anon;
grant select, insert, update, delete on public.avatar_presets to authenticated;
drop policy if exists wom_avatar_read_active on public.avatar_presets;
create policy wom_avatar_read_active on public.avatar_presets for select to authenticated
  using (is_active or (select public.wom_is_admin()));
drop policy if exists wom_avatar_admin_write on public.avatar_presets;
create policy wom_avatar_admin_write on public.avatar_presets for all to authenticated
  using ((select public.wom_is_admin())) with check ((select public.wom_is_admin()));
drop policy if exists wom_avatar_read_restrict on public.avatar_presets;
create policy wom_avatar_read_restrict on public.avatar_presets as restrictive for select to authenticated
  using (is_active or (select public.wom_is_admin()));
drop policy if exists wom_avatar_insert_restrict on public.avatar_presets;
create policy wom_avatar_insert_restrict on public.avatar_presets as restrictive for insert to authenticated
  with check ((select public.wom_is_admin()));
drop policy if exists wom_avatar_update_restrict on public.avatar_presets;
create policy wom_avatar_update_restrict on public.avatar_presets as restrictive for update to authenticated
  using ((select public.wom_is_admin())) with check ((select public.wom_is_admin()));
drop policy if exists wom_avatar_delete_restrict on public.avatar_presets;
create policy wom_avatar_delete_restrict on public.avatar_presets as restrictive for delete to authenticated
  using ((select public.wom_is_admin()));

create table if not exists public.video_playback_events (
  id bigserial primary key,
  show_id uuid not null references public.shows(id) on delete cascade,
  artist_id uuid references public.profiles(id) on delete set null,
  viewer_id uuid references public.profiles(id) on delete set null,
  session_id uuid not null,
  event_type text not null check (event_type in ('play', 'heartbeat', 'ended')),
  watch_seconds integer not null default 0 check (watch_seconds between 0 and 30),
  created_at timestamptz not null default now()
);
create index if not exists wom_events_show_created_idx on public.video_playback_events (show_id, created_at);
create index if not exists wom_events_artist_created_idx on public.video_playback_events (artist_id, created_at);
create index if not exists wom_events_session_show_idx on public.video_playback_events (session_id, show_id);
alter table public.video_playback_events enable row level security;
revoke all on public.video_playback_events from public, anon, authenticated;
revoke all on sequence public.video_playback_events_id_seq from public, anon, authenticated;
grant insert (show_id, artist_id, viewer_id, session_id, event_type, watch_seconds) on public.video_playback_events to authenticated;
grant usage, select on sequence public.video_playback_events_id_seq to authenticated;
drop policy if exists wom_events_insert on public.video_playback_events;
create policy wom_events_insert on public.video_playback_events for insert to authenticated
  with check (
    viewer_id = (select auth.uid())
    and exists (
      select 1 from public.shows as show
      where show.id = video_playback_events.show_id and show.status = 'published'
        and show.artist_id is not distinct from video_playback_events.artist_id
    )
  );

-- Aggregates are available only for the caller's own videos or to an admin.
-- No direct SELECT access to individual playback events is granted.
create or replace function public.wom_video_metrics(p_artist_id uuid default null)
returns table (show_id uuid, title text, artist_id uuid, genre text, views bigint,
  unique_viewers bigint, watch_seconds bigint, completion_rate numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if not public.wom_is_admin() and p_artist_id is distinct from (select auth.uid()) then
    raise exception 'Not authorized';
  end if;
  return query
  with plays as (
    select e.show_id, e.session_id, count(distinct e.viewer_id) as viewers,
      bool_or(e.event_type = 'play') as played,
      bool_or(e.event_type = 'ended') as finished,
      sum(e.watch_seconds)::bigint as seconds
    from public.video_playback_events e
    where p_artist_id is null or e.artist_id = p_artist_id
    group by e.show_id, e.session_id
  )
  select s.id, s.title, s.artist_id, s.genre,
    count(distinct p.session_id) filter (where p.played),
    (select count(distinct e.viewer_id) from public.video_playback_events e
      where e.show_id = s.id and e.event_type = 'play'),
    coalesce(sum(p.seconds), 0)::bigint,
    case when count(p.session_id) filter (where p.played) = 0 then 0::numeric
      else round(100.0 * count(p.session_id) filter (where p.played and p.finished)
        / count(p.session_id) filter (where p.played), 2) end
  from public.shows s left join plays p on p.show_id = s.id
  where (p_artist_id is null or s.artist_id = p_artist_id)
    and (public.wom_is_admin() or s.artist_id = (select auth.uid()))
  group by s.id, s.title, s.artist_id, s.genre;
end $$;

create or replace function public.wom_daily_views(p_artist_id uuid default null)
returns table (view_date date, views bigint, unique_viewers bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if not public.wom_is_admin() and p_artist_id is distinct from (select auth.uid()) then
    raise exception 'Not authorized';
  end if;
  return query
  select (e.created_at at time zone 'UTC')::date,
    count(distinct (e.show_id, e.session_id)), count(distinct e.viewer_id)
  from public.video_playback_events e
  where e.event_type = 'play' and e.created_at >= current_date - interval '29 days'
    and (p_artist_id is null or e.artist_id = p_artist_id)
  group by (e.created_at at time zone 'UTC')::date
  order by 1;
end $$;

create or replace function public.wom_analytics_summary(p_artist_id uuid default null)
returns table (unique_viewers bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if not public.wom_is_admin() and p_artist_id is distinct from (select auth.uid()) then
    raise exception 'Not authorized';
  end if;
  return query select count(distinct e.viewer_id)
    from public.video_playback_events e
    where e.event_type = 'play' and (p_artist_id is null or e.artist_id = p_artist_id);
end $$;
revoke all on function public.wom_video_metrics(uuid), public.wom_daily_views(uuid), public.wom_analytics_summary(uuid) from public, anon;
grant execute on function public.wom_video_metrics(uuid), public.wom_daily_views(uuid), public.wom_analytics_summary(uuid) to authenticated, service_role;

-- QR credentials are never readable through client RLS or Realtime.
-- Desktop status polling must go through a server route with a separate secret.
create table if not exists public.qr_login_sessions (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  status text not null default 'pending' check (status in ('pending', 'approved', 'consumed', 'expired')),
  user_id uuid references auth.users(id) on delete cascade,
  exchange_code text unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.qr_login_sessions enable row level security;
revoke all on public.qr_login_sessions from public, anon, authenticated;
grant all on public.qr_login_sessions to service_role;

create table if not exists public.qr_login_rate_limits (
  rate_key text primary key,
  window_start timestamptz not null default now(),
  requests integer not null default 1
);
alter table public.qr_login_rate_limits enable row level security;
revoke all on public.qr_login_rate_limits from public, anon, authenticated;
grant all on public.qr_login_rate_limits to service_role;

create or replace function public.wom_qr_rate_limit(p_key text, p_limit integer, p_window_seconds integer)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare request_count integer;
begin
  if p_limit < 1 or p_window_seconds < 1 or length(p_key) > 100 then return false; end if;
  insert into public.qr_login_rate_limits as limits (rate_key, window_start, requests)
  values (p_key, now(), 1)
  on conflict (rate_key) do update set
    window_start = case when limits.window_start <= now() - make_interval(secs => p_window_seconds) then now() else limits.window_start end,
    requests = case when limits.window_start <= now() - make_interval(secs => p_window_seconds) then 1 else limits.requests + 1 end
  returning requests into request_count;
  return request_count <= p_limit;
end $$;
revoke all on function public.wom_qr_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.wom_qr_rate_limit(text, integer, integer) to service_role;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    raise exception 'supabase_realtime publication is missing; inspect Realtime setup before migration';
  end if;
  if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'qr_login_sessions'
    ) then
    alter publication supabase_realtime add table public.qr_login_sessions;
  end if;
end $$;

commit;