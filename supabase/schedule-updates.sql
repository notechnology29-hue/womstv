-- Admin-editable programming guide (homepage "Tonight's Schedule" widget + /schedule page)

create table if not exists public.schedule_entries (
  id uuid primary key default uuid_generate_v4(),
  air_date date not null,
  air_time text not null, -- display string, e.g. "7:00 PM"
  sort_time time not null, -- 24h value used for ordering
  title text not null,
  description text,
  type text not null default 'LIVE', -- 'LIVE' | 'PREMIERE'
  duration_minutes integer not null default 30,
  created_at timestamptz not null default now()
);

create index if not exists idx_schedule_entries_date on public.schedule_entries (air_date, sort_time);

alter table public.schedule_entries enable row level security;

drop policy if exists "Anyone can read schedule" on public.schedule_entries;
create policy "Anyone can read schedule"
  on public.schedule_entries for select
  using (true);

-- No insert/update/delete policy: writes only happen through the admin
-- server actions, which use the service-role client and bypass RLS.
