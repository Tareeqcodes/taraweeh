-- Tahajjud Buddy: "Together" (how many are praying tahajjud now, per COUNTRY),
-- and deleting an account. Run all of it in the Supabase SQL editor.
-- Safe to run again.
--
-- Updating from the city version: this stops storing the city, time zone and
-- map point, and removes the dua feature together with its saved duas.
-- (Supabase warns about "destructive operations" because of those lines.)
--
-- Privacy model:
--   * The table has row-level security on and NO policies, so nobody can read
--     or write it directly with the publishable key.
--   * All access goes through the functions below. Writes need a signed-in
--     user (Google sign-in); reads return only per-country totals, never ids.
--   * The only location is the country of the phone's time zone.
--   * Surahs are returned only where at least 5 people are praying, so they
--     can't show what one person recites.

begin;

-- ----------------------------------------------------- the old city version

drop function if exists public.heartbeat(text, text, text, numeric, numeric, int);
drop function if exists public.praying_now(int);
drop function if exists public.send_dua(text);
drop function if exists public.dua_count(text);
drop table if exists public.duas;

-- ---------------------------------------------------------------- table

create table if not exists public.presence (
  user_id   uuid primary key references auth.users (id) on delete cascade,
  country   text        not null,
  surah     smallint    check (surah between 1 and 114),
  last_seen timestamptz not null default now()
);
alter table public.presence
  drop column if exists tz,
  drop column if exists city,
  drop column if exists lat,
  drop column if exists lng;
-- Only who is praying right now lives here; old rows hold country names, not codes.
delete from public.presence where country !~ '^[A-Z]{2}$';
alter table public.presence drop constraint if exists presence_country_code;
alter table public.presence add constraint presence_country_code check (country ~ '^[A-Z]{2}$');
create index if not exists presence_last_seen_idx on public.presence (last_seen);
alter table public.presence enable row level security;

-- -------------------------------------------------------------- functions

-- Called every ~60 s during prayer while "Show me on the map" is on.
create or replace function public.heartbeat(p_country text, p_surah int default null) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;

  insert into public.presence (user_id, country, surah, last_seen)
  values (auth.uid(), upper(p_country), p_surah, now())
  on conflict (user_id) do update
    set country = excluded.country, surah = excluded.surah, last_seen = now();

  -- Housekeeping instead of a cron job: forget anyone not seen for 2 hours.
  delete from public.presence where last_seen < now() - interval '2 hours';
end;
$$;

-- Called when prayer ends or the user turns "Show me on the map" off.
create or replace function public.leave_presence() returns void
language sql security definer set search_path = ''
as $$
  delete from public.presence where user_id = auth.uid();
$$;

-- People seen in the last few minutes, per country, with the top 3 surahs
-- where at least 5 are praying.
create function public.praying_now(p_window_minutes int default 3)
returns table (country text, praying bigint, top_surahs smallint[])
language sql stable security definer set search_path = ''
as $$
  with live as (
    select p.country, p.surah from public.presence p
    where p.last_seen > now() - make_interval(mins => least(greatest(p_window_minutes, 1), 30))
  ),
  totals as (
    select l.country, count(*) as praying from live l group by l.country
  ),
  ranked as (
    select l.country, l.surah,
           row_number() over (partition by l.country order by count(*) desc, l.surah) as rn
    from live l where l.surah is not null
    group by l.country, l.surah
  )
  select t.country, t.praying,
         case when t.praying >= 5
           then coalesce((select array_agg(r.surah order by r.rn) from ranked r where r.country = t.country and r.rn <= 3), '{}')
           else '{}'
         end::smallint[]
  from totals t
  order by t.praying desc, t.country;
$$;

-- Settings → Delete account: removes the caller's own account for good.
-- Sign-in details go with it, and their presence row (on delete cascade).
create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ------------------------------------------------------------ permissions

revoke all on function public.heartbeat(text, int) from public, anon;
revoke all on function public.leave_presence() from public, anon;
revoke all on function public.delete_account() from public, anon;
revoke all on function public.praying_now(int) from public;

grant execute on function public.heartbeat(text, int) to authenticated;
grant execute on function public.leave_presence() to authenticated;
grant execute on function public.delete_account() to authenticated;
grant execute on function public.praying_now(int) to anon, authenticated;

commit;

-- Let the API see the new functions straight away.
notify pgrst, 'reload schema';
