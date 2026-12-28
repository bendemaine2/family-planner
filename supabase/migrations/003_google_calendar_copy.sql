-- Copies events (never jobs) to one Google calendar. The app's list stays the original.
-- A change marks the event as waiting; the calendar-copy function sends it and marks it done.
create extension if not exists pg_net;
create extension if not exists pg_cron;

-- Which calendar. The row itself is added by hand, so the address is not in this file.
create table private.calendar_target (
  only_row boolean primary key default true check (only_row),
  calendar_id text not null,
  timezone text not null default 'Australia/Sydney',
  problem text default 'off',   -- 'off' = no Google key yet, null = working, anything else = what went wrong
  checked_at timestamptz
);
create table private.calendar_sync (
  item_id text primary key,
  event_id text not null,
  version bigint not null default 1,
  removed boolean not null default false,
  waiting boolean not null default true,
  leased_until timestamptz,
  tries int not null default 0,
  next_try timestamptz not null default now(),
  error text,
  synced_at timestamptz
);
alter table private.calendar_target enable row level security;
alter table private.calendar_sync enable row level security;
revoke all on private.calendar_target, private.calendar_sync from public, anon, authenticated;

-- A random password shared only by the database and the function. Nobody needs to see it.
select vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'calendar_copy_token');

create function private.calendar_ping() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://zxysocmoemddnufcpkvb.supabase.co/functions/v1/calendar-copy',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-copy-token', (select decrypted_secret from vault.decrypted_secrets where name = 'calendar_copy_token')),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
exception when others then
  raise warning 'calendar ping failed: %', sqlerrm;  -- the five-minute check picks it up; never block a save
end $$;

create function private.calendar_note() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id text := case when tg_op = 'DELETE' then old.id else new.id end;
begin
  if tg_op = 'UPDATE' and (old.title, old.kind, old.who, old.on_date, old.start_time, old.end_time, old.repeats, old.notes, old.skips)
     is not distinct from (new.title, new.kind, new.who, new.on_date, new.start_time, new.end_time, new.repeats, new.notes, new.skips)
  then return null; end if;

  if tg_op <> 'DELETE' and new.kind = 'event' and new.on_date is not null then
    insert into private.calendar_sync as s (item_id, event_id)
    values (v_id, 'fam' || left(encode(sha256(convert_to(v_id, 'UTF8')), 'hex'), 40))
    on conflict (item_id) do update
      set version = s.version + 1, removed = false, waiting = true, tries = 0, next_try = now(), error = null;
  else
    update private.calendar_sync s
      set version = s.version + 1, removed = true, waiting = true, tries = 0, next_try = now(), error = null
      where s.item_id = v_id and not s.removed;
    if not found then return null; end if;
  end if;
  perform private.calendar_ping();
  return null;
end $$;
create trigger items_calendar after insert or update or delete on public.items
  for each row execute function private.calendar_note();

create function private.calendar_token_ok(p_token text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_token = (select decrypted_secret from vault.decrypted_secrets where name = 'calendar_copy_token'), false);
$$;

-- Hands the function a few waiting events and holds them for a minute, so two runs never send the same one
create function public.calendar_take(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not private.calendar_token_ok(p_token) then return null; end if;
  with due as (
    select item_id from private.calendar_sync
    where waiting and next_try <= now() and (leased_until is null or leased_until < now())
    order by next_try limit 10 for update skip locked
  ), held as (
    update private.calendar_sync s set leased_until = now() + interval '1 minute'
    from due where s.item_id = due.item_id
    returning s.item_id, s.event_id, s.version, s.removed
  )
  select jsonb_build_object('calendar', t.calendar_id, 'timezone', t.timezone, 'rows', coalesce((
    select jsonb_agg(to_jsonb(h) || jsonb_build_object('item', to_jsonb(i))) from held h left join public.items i on i.id = h.item_id), '[]'))
  into v from private.calendar_target t;
  return v;
end $$;

create function public.calendar_done(p_token text, p_item text, p_version bigint, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.calendar_token_ok(p_token) then return; end if;
  if p_error is null then
    update private.calendar_sync set leased_until = null, waiting = (version <> p_version), error = null, tries = 0, synced_at = now()
    where item_id = p_item;
  else
    update private.calendar_sync set leased_until = null, error = left(p_error, 300), tries = tries + 1,
      next_try = now() + least(interval '6 hours', interval '1 minute' * power(2, least(tries, 9)))
    where item_id = p_item;
  end if;
end $$;

create function public.calendar_health(p_token text, p_problem text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.calendar_token_ok(p_token) then return false; end if;
  update private.calendar_target set problem = left(p_problem, 300), checked_at = now() where only_row;
  return true;
end $$;

-- What the app shows the family about the copy
create function public.calendar_status() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select private.is_family()) then (
    select jsonb_build_object('problem', case when t.calendar_id is null then 'off' else t.problem end,
      'waiting', (select count(*) from private.calendar_sync where waiting),
      'error', (select s.error from private.calendar_sync s where s.waiting and s.error is not null order by s.next_try desc limit 1))
    from (select 1) one left join private.calendar_target t on true) end;
$$;

revoke all on function private.calendar_ping(), private.calendar_note(), private.calendar_token_ok(text) from public, anon, authenticated;
revoke all on function public.calendar_take(text), public.calendar_done(text, text, bigint, text), public.calendar_health(text, text) from public, anon, authenticated;
revoke all on function public.calendar_status() from public, anon;
grant execute on function public.calendar_take(text), public.calendar_done(text, text, bigint, text), public.calendar_health(text, text) to service_role;
grant execute on function public.calendar_status() to authenticated;

-- Safety net: every five minutes, send anything still waiting
select cron.schedule('calendar-copy', '*/5 * * * *', $$
  select private.calendar_ping() where exists (
    select 1 from private.calendar_sync where waiting and next_try <= now() and (leased_until is null or leased_until < now()))
$$);
