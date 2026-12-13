-- Tahajjud Buddy: private circles (invitations, a shared alarm, "Wake the
-- others"). Run all of it in the Supabase SQL editor, after together.sql.
-- Safe to run again: it never deletes circles or members.
--
-- Privacy model:
--   * Every table has row-level security on and NO policies, so nobody can
--     read or write one directly with the publishable key. All access goes
--     through the functions below, and each one checks who is asking.
--   * A circle can't be searched for. The only way in is an invitation code,
--     and the person who made the circle says yes to each request.
--   * Nobody is ever told WHO is up or asleep, only how many, and only in
--     circles of three or more (in a pair, a number would say who).
--   * "Up tonight" is wiped within 12 hours, by a job that runs every hour
--     whether or not anyone opens the app.
--   * No location is stored. For "Wake the others" a phone saves only the
--     times it may be woken between, and only if its owner allowed it.

begin;

-- Sends the notifications, from inside the database.
create extension if not exists pg_net;
-- Runs the hourly clean-up.
create extension if not exists pg_cron;

-- --------------------------------------------------------------- tables

create table if not exists public.circles (
  id            uuid primary key default gen_random_uuid(),
  name          text        not null check (char_length(name) between 1 and 24),
  created_at    timestamptz not null default now(),
  -- 'fajr': alarm_minutes before each person's own Fajr. 'fixed': alarm_time. Null: no alarm.
  alarm_kind    text        check (alarm_kind in ('fajr', 'fixed')),
  alarm_minutes smallint    check (alarm_minutes between 5 and 300),
  alarm_time    time,
  -- Goes up with every change, so a phone can say which version it has set.
  alarm_version int         not null default 0
);

create table if not exists public.circle_members (
  id            uuid primary key default gen_random_uuid(),
  circle_id     uuid        not null references public.circles (id) on delete cascade,
  user_id       uuid        not null references auth.users (id) on delete cascade,
  display_name  text        not null check (char_length(display_name) between 1 and 20),
  is_owner      boolean     not null default false,
  approved      boolean     not null default false,
  joined_at     timestamptz not null default now(),
  may_wake      boolean     not null default false,
  -- Their answer to "Wake together": the circle's alarm, their own, or not yet.
  alarm_choice  text        check (alarm_choice in ('circle', 'own')),
  ready_version int,
  up_at         timestamptz,
  hidden_until  timestamptz,
  unique (circle_id, user_id)
);
create index if not exists circle_members_user_idx on public.circle_members (user_id);
create index if not exists circle_members_up_idx on public.circle_members (up_at) where up_at is not null;

create table if not exists public.circle_invites (
  code       text primary key,
  circle_id  uuid        not null references public.circles (id) on delete cascade,
  expires_at timestamptz not null
);

-- Where to send a notification, and the times (minutes after midnight, UTC)
-- between which this person may be woken: their last third of the night to Fajr.
create table if not exists public.circle_devices (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  token      text        not null unique check (token ~ '^Expo(nent)?PushToken\[.+\]$'),
  wake_from  smallint    check (wake_from between 0 and 1439),
  wake_until smallint    check (wake_until between 0 and 1439),
  fajr       text        check (fajr ~ '^\d\d:\d\d$'),
  woken_at   timestamptz,
  updated_at timestamptz not null default now()
);

-- Wrong codes, so they can't be guessed one after another.
create table if not exists public.circle_tries (
  user_id uuid        not null references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);

-- Notifications sent in the last day, so nobody can be flooded with them. Kept
-- when someone leaves: that is how asking over and over is noticed.
create table if not exists public.circle_notices (
  circle_id uuid        not null references public.circles (id) on delete cascade,
  user_id   uuid        not null references auth.users (id) on delete cascade,
  kind      text        not null check (kind in ('ask', 'alarm')),
  at        timestamptz not null default now()
);
create index if not exists circle_notices_idx on public.circle_notices (circle_id, kind, at);

-- "Report this circle". Read these in the Supabase table editor.
create table if not exists public.circle_reports (
  id           bigint generated always as identity primary key,
  at           timestamptz not null default now(),
  circle_id    uuid        not null,
  circle_name  text        not null,
  member_names text[]      not null,
  reason       text        not null default '',
  reporter     uuid        references auth.users (id) on delete set null
);

-- Words no circle or display name may contain. Add your own in the table editor.
create table if not exists public.blocked_words (word text primary key check (word = lower(word)));
insert into public.blocked_words (word) values
  ('fuck'), ('fucker'), ('fucking'), ('motherfucker'), ('shit'), ('bullshit'), ('bitch'), ('bastard'), ('cunt'),
  ('pussy'), ('whore'), ('slut'), ('nigger'), ('nigga'), ('faggot'), ('retard'), ('porn'), ('rapist'), ('nazi'), ('terrorist')
on conflict do nothing;

alter table public.circles        enable row level security;
alter table public.circle_members enable row level security;
alter table public.circle_invites enable row level security;
alter table public.circle_devices enable row level security;
alter table public.circle_tries   enable row level security;
alter table public.circle_notices enable row level security;
alter table public.circle_reports enable row level security;
alter table public.blocked_words  enable row level security;
revoke all on public.circles, public.circle_members, public.circle_invites, public.circle_devices,
  public.circle_tries, public.circle_notices, public.circle_reports, public.blocked_words from anon, authenticated;

-- ------------------------------------------------ helpers (not callable)

create or replace function public.circle_me() returns uuid
language plpgsql stable security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'sign in required' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

-- The caller's row in a circle they belong to (approved), or an error.
create or replace function public.circle_mine(p_circle uuid, p_owner boolean default false) returns public.circle_members
language plpgsql stable security definer set search_path = ''
as $$
declare
  m public.circle_members;
begin
  select * into m from public.circle_members x
  where x.circle_id = p_circle and x.user_id = public.circle_me() and x.approved and (x.is_owner or not p_owner);
  if m.id is null then
    raise exception 'not in this circle' using errcode = '42501';
  end if;
  return m;
end;
$$;

-- A name people typed: tidied, and refused if empty, too long, a link or rude.
create or replace function public.circle_text(p_text text, p_max int) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  v text := regexp_replace(coalesce(p_text, ''), '[\u0001-\u001F\u007F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]', ' ', 'g');
  plain text;
begin
  v := btrim(regexp_replace(v, '\s+', ' ', 'g'));
  if v = '' then raise exception 'name_empty' using errcode = '22023'; end if;
  if char_length(v) > p_max then raise exception 'name_long' using errcode = '22023'; end if;
  if v ~* '(https?:|www\.|\.(com|net|org|io|me|co|app|link)\M|@)' then
    raise exception 'name_refused' using errcode = '22023';
  end if;
  plain := translate(lower(v), '013457@$!', 'oieastasi');
  if exists (select 1 from public.blocked_words b where lower(v) ~ ('\m' || b.word || '\M') or plain ~ ('\m' || b.word || '\M')) then
    raise exception 'name_refused' using errcode = '22023';
  end if;
  return v;
end;
$$;

-- A notification to some people, through Expo's push service. Sent after the
-- transaction ends; people without a saved phone are skipped.
create or replace function public.circle_push(p_users uuid[], p_circle uuid, p_body text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  messages jsonb;
begin
  select jsonb_agg(jsonb_build_object(
    'to', d.token, 'body', p_body, 'sound', 'default', 'channelId', 'circle',
    'data', jsonb_build_object('circle', p_circle)))
  into messages from public.circle_devices d where d.user_id = any (p_users);
  if messages is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := messages);
  end if;
end;
$$;

-- May this be announced? Each person's request is told once a day, and changes
-- to a circle's alarm three times. The change itself always goes through.
create or replace function public.circle_may_tell(p_circle uuid, p_kind text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.circle_me();
  sent int;
begin
  select count(*) into sent from public.circle_notices n
  where n.circle_id = p_circle and n.kind = p_kind and n.at > now() - interval '1 day' and (p_kind <> 'ask' or n.user_id = me);
  if sent >= (case p_kind when 'ask' then 1 else 3 end) then return false; end if;
  insert into public.circle_notices (circle_id, user_id, kind) values (p_circle, me, p_kind);
  return true;
end;
$$;

-- Every hour: forget who was up, and everything else that has run out.
create or replace function public.circle_tidy() returns void
language sql security definer set search_path = ''
as $$
  update public.circle_members set up_at = null where up_at < now() - interval '11 hours';
  update public.circle_members set hidden_until = null where hidden_until < now();
  delete from public.circle_invites where expires_at < now();
  delete from public.circle_tries where at < now() - interval '1 hour';
  delete from public.circle_notices where at < now() - interval '1 day';
  delete from public.presence where last_seen < now() - interval '2 hours';
$$;

-- When someone leaves (or deletes their account): an empty circle goes, and
-- one whose maker left passes to the member who has been there longest.
create or replace function public.circle_after_leave() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.circle_members m where m.circle_id = old.circle_id and m.approved) then
    delete from public.circles c where c.id = old.circle_id;
  elsif old.is_owner then
    update public.circle_members set is_owner = true
    where id = (select m.id from public.circle_members m where m.circle_id = old.circle_id and m.approved order by m.joined_at, m.id limit 1);
  end if;
  return null;
end;
$$;
drop trigger if exists circle_after_leave on public.circle_members;
create trigger circle_after_leave after delete on public.circle_members
  for each row execute function public.circle_after_leave();

-- ---------------------------------------------------- making and joining

create or replace function public.make_circle(p_name text, p_display_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.circle_me();
  circle uuid;
begin
  if (select count(*) from public.circle_members m where m.user_id = me) >= 10 then
    raise exception 'too_many_circles' using errcode = '22023';
  end if;
  insert into public.circles (name) values (public.circle_text(p_name, 24)) returning id into circle;
  insert into public.circle_members (circle_id, user_id, display_name, is_owner, approved)
  values (circle, me, public.circle_text(p_display_name, 20), true, true);
  return circle;
end;
$$;

create or replace function public.rename_circle(p_circle uuid, p_name text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.circle_mine(p_circle, true);
  update public.circles set name = public.circle_text(p_name, 24) where id = p_circle;
end;
$$;

-- The circle's invitation code: the current one while it has a day left, else a new one for 7 days.
create or replace function public.circle_invite(p_circle uuid) returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; -- no 0/O, 1/I/L
  bytes bytea;
  v text;
begin
  perform public.circle_mine(p_circle);
  delete from public.circle_invites i where i.expires_at < now();
  return query select i.code, i.expires_at from public.circle_invites i
    where i.circle_id = p_circle and i.expires_at > now() + interval '1 day' order by i.expires_at desc limit 1;
  if found then return; end if;
  loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    select string_agg(substr(letters, get_byte(bytes, n) % 31 + 1, 1), '' order by n) into v from generate_series(0, 5) n;
    begin
      return query insert into public.circle_invites as i (code, circle_id, expires_at)
        values (v, p_circle, now() + interval '7 days') returning i.code, i.expires_at;
      return;
    exception when unique_violation then -- taken: try another
    end;
  end loop;
end;
$$;

-- "Make a new code": the old one stops working at once. The circle's maker only.
create or replace function public.renew_circle_invite(p_circle uuid) returns table (code text, expires_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.circle_mine(p_circle, true);
  delete from public.circle_invites i where i.circle_id = p_circle;
  return query select * from public.circle_invite(p_circle);
end;
$$;

-- Which circle a code is for, before joining it. No row: the code doesn't work.
create or replace function public.look_up_invite(p_code text) returns table (circle uuid, name text, members bigint, already boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.circle_me();
begin
  delete from public.circle_tries t where t.at < now() - interval '1 hour';
  if (select count(*) from public.circle_tries t where t.user_id = me) >= 10 then
    raise exception 'too_many_tries' using errcode = '22023';
  end if;
  return query
    select c.id, c.name,
           (select count(*) from public.circle_members m where m.circle_id = c.id and m.approved),
           exists (select 1 from public.circle_members m where m.circle_id = c.id and m.user_id = me)
    from public.circle_invites i join public.circles c on c.id = i.circle_id
    where i.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) and i.expires_at > now();
  if not found then insert into public.circle_tries (user_id) values (me); end if;
end;
$$;

-- Ask to join. The person who made the circle decides. False: the code doesn't work.
create or replace function public.join_circle(p_code text, p_display_name text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.circle_me();
  found_circle record;
  v_name text := public.circle_text(p_display_name, 20);
begin
  select * into found_circle from public.look_up_invite(p_code);
  if found_circle.circle is null then return false; end if;
  if found_circle.already then return true; end if;
  if (select count(*) from public.circle_members m where m.user_id = me) >= 10 then
    raise exception 'too_many_circles' using errcode = '22023';
  end if;
  if (select count(*) from public.circle_members m where m.circle_id = found_circle.circle) >= 20 then
    raise exception 'circle_full' using errcode = '22023';
  end if;
  insert into public.circle_members (circle_id, user_id, display_name) values (found_circle.circle, me, v_name);
  if public.circle_may_tell(found_circle.circle, 'ask') then
    perform public.circle_push(
      array(select m.user_id from public.circle_members m where m.circle_id = found_circle.circle and m.is_owner),
      found_circle.circle, v_name || ' asked to join ' || found_circle.name || '.');
  end if;
  return true;
end;
$$;

create or replace function public.answer_request(p_member uuid, p_yes boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  m public.circle_members;
begin
  select * into m from public.circle_members x where x.id = p_member;
  perform public.circle_mine(m.circle_id, true);
  if m.approved then return; end if;
  if not p_yes then
    delete from public.circle_members where id = p_member;
    return;
  end if;
  perform 1 from public.circles c where c.id = m.circle_id for update; -- one answer at a time, so ten stays ten
  if (select count(*) from public.circle_members x where x.circle_id = m.circle_id and x.approved) >= 10 then
    raise exception 'circle_full' using errcode = '22023';
  end if;
  update public.circle_members set approved = true, joined_at = now() where id = p_member;
  perform public.circle_push(array[m.user_id], m.circle_id, 'You are in ' || (select c.name from public.circles c where c.id = m.circle_id) || '.');
end;
$$;

-- Leave a circle, or (its maker only) take someone else out.
create or replace function public.leave_circle(p_circle uuid) returns void
language sql security definer set search_path = ''
as $$
  delete from public.circle_members where circle_id = p_circle and user_id = public.circle_me();
$$;

-- Taking someone out also cancels the code, so they can't ask again with it.
create or replace function public.remove_member(p_member uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  circle uuid := (select m.circle_id from public.circle_members m where m.id = p_member);
begin
  perform public.circle_mine(circle, true);
  delete from public.circle_members where id = p_member and user_id <> public.circle_me();
  if found then delete from public.circle_invites i where i.circle_id = circle; end if;
end;
$$;

create or replace function public.report_circle(p_circle uuid, p_reason text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.circle_mine(p_circle);
  insert into public.circle_reports (circle_id, circle_name, member_names, reason, reporter)
  select c.id, c.name, array(select m.display_name from public.circle_members m where m.circle_id = c.id), left(coalesce(p_reason, ''), 500), public.circle_me()
  from public.circles c where c.id = p_circle;
end;
$$;

-- -------------------------------------------------------------- reading

-- Everything the app shows about the caller's circles. Never says who is up.
-- `up` is null in circles of fewer than three; `someone_up` says whether anyone else is.
create or replace function public.my_circles() returns table (
  id uuid, name text, is_owner boolean, approved boolean, members bigint, waiting bigint,
  up bigint, someone_up boolean,
  alarm_kind text, alarm_minutes smallint, alarm_time text, alarm_version int, alarm_choice text,
  waking bigint, ready bigint, may_wake boolean, hidden boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.circle_me();
begin
  update public.circle_members x set up_at = null where x.up_at < now() - interval '11 hours';
  return query
    select c.id, c.name, mine.is_owner, mine.approved,
           n.members, case when mine.is_owner then n.waiting else 0 end,
           case when n.members >= 3 then n.up end, n.others_up > 0,
           c.alarm_kind, c.alarm_minutes, to_char(c.alarm_time, 'HH24:MI'), c.alarm_version, mine.alarm_choice,
           n.waking, n.ready, mine.may_wake, coalesce(mine.hidden_until > now(), false)
    from public.circle_members mine
    join public.circles c on c.id = mine.circle_id
    cross join lateral (
      select count(*) filter (where m.approved) as members,
             count(*) filter (where not m.approved) as waiting,
             count(*) filter (where m.approved and m.up_at is not null) as up,
             count(*) filter (where m.approved and m.up_at is not null and m.user_id <> me) as others_up,
             count(*) filter (where m.approved and m.alarm_choice = 'circle') as waking,
             count(*) filter (where m.approved and m.alarm_choice = 'circle' and m.ready_version = c.alarm_version) as ready
      from public.circle_members m where m.circle_id = c.id and mine.approved
    ) n
    where mine.user_id = me
    order by mine.joined_at;
end;
$$;

-- The people in a circle: names only. Requests are shown to its maker.
create or replace function public.circle_people(p_circle uuid) returns table (id uuid, display_name text, is_owner boolean, approved boolean, is_me boolean)
language plpgsql security definer set search_path = ''
as $$
declare
  mine public.circle_members := public.circle_mine(p_circle);
begin
  return query select m.id, m.display_name, m.is_owner, m.approved, m.user_id = mine.user_id
    from public.circle_members m where m.circle_id = p_circle and (m.approved or mine.is_owner)
    order by m.approved, m.is_owner desc, m.joined_at;
end;
$$;

-- --------------------------------------------------------- the alarm

-- Set (or, with no kind, turn off) the circle's alarm. Its maker only.
create or replace function public.set_circle_alarm(p_circle uuid, p_kind text, p_minutes int default null, p_time text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mine public.circle_members := public.circle_mine(p_circle, true);
  c public.circles;
  at_label text;
begin
  if p_kind is not null and not coalesce((p_kind = 'fajr' and p_minutes is not null) or (p_kind = 'fixed' and p_time is not null), false) then
    raise exception 'bad alarm' using errcode = '22023';
  end if;
  update public.circles x set
    alarm_kind = p_kind,
    alarm_minutes = case when p_kind = 'fajr' then p_minutes end,
    alarm_time = case when p_kind = 'fixed' then p_time::time end,
    alarm_version = x.alarm_version + 1
  where x.id = p_circle returning * into c;
  if p_kind is null then
    update public.circle_members m set alarm_choice = null, ready_version = null where m.circle_id = p_circle;
    return;
  end if;
  if not public.circle_may_tell(p_circle, 'alarm') then return; end if;
  at_label := case when p_kind = 'fixed' then 'at ' || to_char(c.alarm_time, 'HH24:MI') else p_minutes || ' minutes before Fajr' end;
  perform public.circle_push(
    array(select m.user_id from public.circle_members m where m.circle_id = p_circle and m.approved and m.alarm_choice = 'circle' and m.id <> mine.id),
    p_circle, c.name || ' now wakes ' || at_label || '. Open the app to set it on your phone.');
  perform public.circle_push(
    array(select m.user_id from public.circle_members m where m.circle_id = p_circle and m.approved and m.alarm_choice is null and m.id <> mine.id),
    p_circle, c.name || ' invites you to wake together, ' || at_label || '.');
end;
$$;

-- The caller's answer to "Wake together": 'circle' or 'own'.
create or replace function public.answer_circle_alarm(p_circle uuid, p_choice text) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mine public.circle_members := public.circle_mine(p_circle);
begin
  update public.circle_members set alarm_choice = p_choice, ready_version = null where id = mine.id;
end;
$$;

-- "This phone has set the alarm, version N."
create or replace function public.circle_alarm_ready(p_circle uuid, p_version int) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mine public.circle_members := public.circle_mine(p_circle);
begin
  update public.circle_members set ready_version = p_version where id = mine.id and alarm_choice = 'circle';
end;
$$;

-- ------------------------------------------------------------- tonight

-- The caller is up: counted in all their circles, except where they are hidden tonight.
create or replace function public.i_am_up() returns void
language sql security definer set search_path = ''
as $$
  update public.circle_members set up_at = now()
  where user_id = public.circle_me() and approved and (hidden_until is null or hidden_until < now());
$$;

create or replace function public.set_may_wake(p_circle uuid, p_on boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mine public.circle_members := public.circle_mine(p_circle);
begin
  update public.circle_members set may_wake = p_on where id = mine.id;
end;
$$;

-- "Hide me tonight": not counted as up, and not woken, for the next 12 hours.
create or replace function public.hide_tonight(p_circle uuid, p_on boolean) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mine public.circle_members := public.circle_mine(p_circle);
begin
  update public.circle_members set hidden_until = case when p_on then now() + interval '12 hours' end, up_at = case when p_on then null else up_at end
  where id = mine.id;
end;
$$;

-- Where to reach the caller's phone, and when they may be woken. One phone per
-- person: the latest one that opened the app.
create or replace function public.save_circle_device(p_token text, p_wake_from int default null, p_wake_until int default null, p_fajr text default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := public.circle_me();
begin
  delete from public.circle_devices d where d.token = p_token and d.user_id <> me; -- someone else signed in on this phone before
  insert into public.circle_devices (user_id, token, wake_from, wake_until, fajr, updated_at)
  values (me, p_token, p_wake_from, p_wake_until, p_fajr, now())
  on conflict (user_id) do update set token = excluded.token, wake_from = excluded.wake_from,
    wake_until = excluded.wake_until, fajr = excluded.fajr, updated_at = now();
end;
$$;

create or replace function public.forget_circle_device() returns void
language sql security definer set search_path = ''
as $$
  delete from public.circle_devices where user_id = public.circle_me();
$$;

-- "Wake the others": a notification to those who allowed it, aren't up, and
-- are between the last third of their night and their Fajr. At most once a
-- night each. Says nothing back, so it can't show who is asleep.
create or replace function public.wake_others(p_circle uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  mine public.circle_members := public.circle_mine(p_circle);
  circle_name text := (select c.name from public.circles c where c.id = p_circle);
  minute_now int := extract(hour from now() at time zone 'utc') * 60 + extract(minute from now() at time zone 'utc');
  messages jsonb;
begin
  update public.circle_members set up_at = now() where id = mine.id and (hidden_until is null or hidden_until < now());
  with woken as (
    update public.circle_devices d set woken_at = now()
    from public.circle_members m
    where m.circle_id = p_circle and m.user_id = d.user_id and m.id <> mine.id
      and m.approved and m.may_wake
      and (m.up_at is null or m.up_at < now() - interval '12 hours')
      and (m.hidden_until is null or m.hidden_until < now())
      and (d.woken_at is null or d.woken_at < now() - interval '12 hours')
      and d.updated_at > now() - interval '14 days' -- older times have drifted from the real Fajr
      and d.wake_from is not null and d.wake_until is not null
      and case when d.wake_from <= d.wake_until then minute_now between d.wake_from and d.wake_until
               else minute_now >= d.wake_from or minute_now <= d.wake_until end
    returning d.token, d.fajr
  )
  select jsonb_agg(jsonb_build_object(
    'to', w.token,
    'body', 'Someone in ' || circle_name || ' is up and thought of you.' || coalesce(' Fajr is at ' || w.fajr || '.', ''),
    'sound', 'tahajjud_chime.wav', 'priority', 'high', 'interruptionLevel', 'time-sensitive',
    'channelId', 'circle-wake', 'ttl', 1800, 'data', jsonb_build_object('circle', p_circle)))
  into messages from woken w;
  if messages is not null then
    perform net.http_post(url := 'https://exp.host/--/api/v2/push/send', body := messages);
  end if;
end;
$$;

-- ------------------------------------------------------------ permissions

-- Helpers: nobody outside the database.
revoke all on function public.circle_me(), public.circle_mine(uuid, boolean), public.circle_text(text, int),
  public.circle_push(uuid[], uuid, text), public.circle_may_tell(uuid, text), public.circle_tidy(), public.circle_after_leave()
  from public, anon, authenticated;

-- The rest: signed-in people only.
do $$
declare
  f text;
begin
  foreach f in array array[
    'make_circle(text, text)', 'rename_circle(uuid, text)', 'circle_invite(uuid)', 'renew_circle_invite(uuid)', 'look_up_invite(text)', 'join_circle(text, text)',
    'answer_request(uuid, boolean)', 'leave_circle(uuid)', 'remove_member(uuid)', 'report_circle(uuid, text)',
    'my_circles()', 'circle_people(uuid)', 'set_circle_alarm(uuid, text, int, text)', 'answer_circle_alarm(uuid, text)',
    'circle_alarm_ready(uuid, int)', 'i_am_up()', 'set_may_wake(uuid, boolean)', 'hide_tonight(uuid, boolean)',
    'save_circle_device(text, int, int, text)', 'forget_circle_device()', 'wake_others(uuid)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;

-- At 17 minutes past every hour (running this script again replaces the job).
select cron.schedule('tahajjud-circle-tidy', '17 * * * *', 'select public.circle_tidy()');

commit;

-- Let the API see the new functions straight away.
notify pgrst, 'reload schema';
