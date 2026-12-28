-- Big events (with a last day) and jobs that belong to a big event or a goal
alter table public.items
  add column big boolean not null default false,
  add column until date,
  add column part_of text check (char_length(part_of) <= 80),
  add constraint items_until_after check (until is null or until > on_date);
create index items_part_of on public.items (part_of) where part_of is not null;

create table public.goals (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 80),
  who text not null default '' check (who in ('', 'Ben', 'Bridget', 'Both')),
  kind text not null default 'n' check (kind in ('n', '$', 'jobs')),
  have numeric not null default 0 check (have >= 0),
  want numeric not null default 0 check (want >= 0),
  by date,
  notes text not null default '' check (char_length(notes) <= 400),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index goals_created_by on public.goals (created_by);

-- Monthly spending targets, one row for each of the three groups
create table public.money_targets (
  id text primary key check (id in ('Fixed', 'Essentials', 'Discretionary')),
  amount numeric not null check (amount > 0),
  updated_at timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['goals', 'money_targets'] loop
    execute format('create trigger %1$s_touch before update on public.%1$s for each row execute function private.touch()', t);
    execute format('alter table public.%s enable row level security', t);
    execute format('revoke all on public.%s from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%s to authenticated', t);
    execute format('grant all on public.%s to service_role', t);
    execute format('create policy "family only" on public.%s for all to authenticated using ((select private.is_family())) with check ((select private.is_family()))', t);
    execute format('alter publication supabase_realtime add table public.%s', t);
  end loop;
end $$;

-- The money summary: one row, totals only
create table private.money_snapshot (
  only_row boolean primary key default true check (only_row),
  summary jsonb,
  problem text default 'off',   -- 'off' = no PocketSmith key yet, null = working
  tried_at timestamptz,
  updated_at timestamptz
);
alter table private.money_snapshot enable row level security;
revoke all on private.money_snapshot from public, anon, authenticated;
insert into private.money_snapshot default values;

create function public.money_save(p_token text, p_problem text default null, p_summary jsonb default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.calendar_token_ok(p_token) then return false; end if;
  update private.money_snapshot set tried_at = now(), problem = left(p_problem, 300),
    summary = coalesce(p_summary, summary), updated_at = case when p_summary is null then updated_at else now() end
    where only_row;
  return true;
end $$;

create function public.money_summary() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when (select private.is_family()) then
    (select coalesce(m.summary, '{}') || jsonb_build_object('problem', m.problem, 'updated', m.updated_at) from private.money_snapshot m) end;
$$;

create function private.money_ping() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://zxysocmoemddnufcpkvb.supabase.co/functions/v1/money-refresh',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-copy-token', (select decrypted_secret from vault.decrypted_secrets where name = 'calendar_copy_token')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
end $$;

revoke all on function private.money_ping(), public.money_save(text, text, jsonb), public.money_summary() from public, anon, authenticated;
grant execute on function public.money_save(text, text, jsonb) to service_role;
grant execute on function public.money_summary() to authenticated;

-- Every ten minutes until it first works, then every six hours
select cron.schedule('money-refresh', '*/10 * * * *', $$
  select private.money_ping() from private.money_snapshot where updated_at is null or updated_at < now() - interval '6 hours'
$$);

-- The Google copy also sends an event again when its last day changes
create or replace function private.calendar_note() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id text := case when tg_op = 'DELETE' then old.id else new.id end;
begin
  if tg_op = 'UPDATE' and (old.title, old.kind, old.who, old.on_date, old.start_time, old.end_time, old.repeats, old.notes, old.skips, old.until)
     is not distinct from (new.title, new.kind, new.who, new.on_date, new.start_time, new.end_time, new.repeats, new.notes, new.skips, new.until)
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
