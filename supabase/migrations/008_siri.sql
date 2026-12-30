-- "Hey Siri, home job". Each person's iPhone has its own key. Only a scrambled copy is kept, so nobody can read it back.
create table private.siri_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key_hash bytea not null unique,
  made_at timestamptz not null default now(),
  used_at timestamptz
);
-- One row per conversation. "made" lists what it added, so a correction can only ever touch those things.
create table private.siri_chats (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  made jsonb not null default '[]',
  last_at timestamptz not null default now()
);
create index siri_chats_user on private.siri_chats (user_id, last_at desc);
-- The exact words, kept before anything else happens so nothing is lost. Cleared after 30 days.
create table private.siri_said (
  id bigint generated always as identity primary key,
  chat uuid not null references private.siri_chats(id) on delete cascade,
  words text not null check (char_length(words) <= 2000),
  at timestamptz not null default now()
);
create index siri_said_chat on private.siri_said (chat);
alter table private.siri_keys enable row level security;
alter table private.siri_chats enable row level security;
alter table private.siri_said enable row level security;
revoke all on private.siri_keys, private.siri_chats, private.siri_said from public, anon, authenticated;

-- A signed-in family member makes a key for their phone. Making another turns the old one off.
create function public.siri_key() returns text
language plpgsql security definer set search_path = '' as $$
declare k text := 'week_' || encode(extensions.gen_random_bytes(24), 'hex');
begin
  if not private.is_family() then return null; end if;
  insert into private.siri_keys as s (user_id, key_hash) values ((select auth.uid()), sha256(convert_to(k, 'UTF8')))
    on conflict (user_id) do update set key_hash = excluded.key_hash, made_at = now(), used_at = null;
  return k;
end $$;

-- Checks the key, keeps the words, and hands back what this conversation has added so far. Nothing comes back for a wrong key.
create function public.siri_start(p_key text, p_words text, p_first boolean, p_ask boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid; v_name text; c private.siri_chats; a private.reader_about; used int := 0;
begin
  select k.user_id, f.name into u, v_name from private.siri_keys k join auth.users x on x.id = k.user_id
    join private.family f on f.email = lower(x.email) where k.key_hash = sha256(convert_to(coalesce(p_key, ''), 'UTF8'));
  if u is null then return null; end if;
  update private.siri_keys set used_at = now() where user_id = u;
  delete from private.siri_chats where last_at < now() - interval '30 days';
  if not p_first then
    update private.siri_chats set last_at = now() where id = (select id from private.siri_chats
      where user_id = u and last_at > now() - interval '30 minutes' order by last_at desc limit 1) returning * into c;
  end if;
  if c.id is null then insert into private.siri_chats (user_id) values (u) returning * into c; end if;
  if p_words <> '' then insert into private.siri_said (chat, words) values (c.id, left(p_words, 2000)); end if;
  if not p_ask then return jsonb_build_object('chat', c.id, 'speaker', v_name); end if;
  select * into a from private.reader_about;
  insert into private.reader_use as r (day, times) values ((now() at time zone 'Australia/Sydney')::date, 1)
    on conflict (day) do update set times = r.times + 1 returning times into used;
  return jsonb_build_object('chat', c.id, 'speaker', v_name, 'over', used > a.daily_limit, 'about', a.about, 'shops', a.shops,
    'heard', (select string_agg(words, ' ' order by id) from private.siri_said where chat = c.id),
    'shopping', (select coalesce(jsonb_agg(to_jsonb(s) order by s.chosen desc, s.updated_at desc), '[]') from public.shopping s),
    'made', (select coalesce(jsonb_agg(m.v || jsonb_build_object('row', coalesce(to_jsonb(i), to_jsonb(s))) order by m.o), '[]')
      from jsonb_array_elements(c.made) with ordinality m(v, o)
      left join public.items i on m.v->>'t' = 'items' and i.id = m.v->>'id'
      left join public.shopping s on m.v->>'t' = 'shopping' and s.id = m.v->>'id'
      where coalesce(i.id, s.id) is not null));
end $$;

-- Saves one turn, all or nothing. It can only take away things this conversation added.
create function public.siri_save(p_chat uuid, p_words text, p_items jsonb, p_shopping jsonb, p_drop text[], p_made jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare c private.siri_chats; mine text[];
begin
  select * into c from private.siri_chats where id = p_chat for update;
  if c.id is null then return false; end if;
  select coalesce(array_agg(v->>'id'), '{}') into mine from jsonb_array_elements(c.made) v;
  delete from public.items where id = any(p_drop) and id = any(mine);
  delete from public.shopping where id = any(p_drop) and id = any(mine);
  insert into public.items as o (id, title, kind, who, on_date, start_time, end_time, repeats, do_first, notes, big, until, said, created_by)
    select r.id, r.title, r.kind, r.who, r.on_date, r.start_time, r.end_time, r.repeats, r.do_first, r.notes, r.big, r.until, left(p_words, 2000), c.user_id
    from jsonb_populate_recordset(null::public.items, p_items) r
    on conflict (id) do update set title = excluded.title, kind = excluded.kind, who = excluded.who, on_date = excluded.on_date,
      start_time = excluded.start_time, end_time = excluded.end_time, repeats = excluded.repeats, do_first = excluded.do_first,
      notes = excluded.notes, big = excluded.big, until = excluded.until where o.id = any(mine);
  insert into public.shopping (id, name, amount, shop, section, needed, chosen, created_by)
    select r.id, r.name, r.amount, r.shop, r.section, r.needed, r.chosen, c.user_id from jsonb_populate_recordset(null::public.shopping, p_shopping) r
    on conflict (id) do update set amount = excluded.amount, shop = excluded.shop, section = excluded.section, needed = excluded.needed, chosen = excluded.chosen;
  update private.siri_chats set made = p_made, last_at = now() where id = c.id;
  return true;
end $$;

revoke all on function public.siri_key(), public.siri_start(text, text, boolean, boolean), public.siri_save(uuid, text, jsonb, jsonb, text[], jsonb) from public, anon, authenticated;
grant execute on function public.siri_key() to authenticated;
grant execute on function public.siri_start(text, text, boolean, boolean), public.siri_save(uuid, text, jsonb, jsonb, text[], jsonb) to service_role;
