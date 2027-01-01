-- An event or job only one of them can see. The database itself refuses it to the other person's sign-in.
-- Empty (null) means both can see it. Older copies of the app don't know about this column, and saving from them leaves it alone.
alter table public.items add column only_for text check (only_for in ('Ben','Bridget'));
alter policy "family only" on public.items
  using ((select private.is_family()) and (only_for is null or only_for = (select private.me_name())))
  with check ((select private.is_family()) and (only_for is null or only_for = (select private.me_name())));

-- Which of them is signed in, so the app knows whose name to put on a private one
create function public.who_am_i() returns text
language sql stable security definer set search_path = '' as $$ select private.me_name() $$;
revoke all on function public.who_am_i() from public, anon;
grant execute on function public.who_am_i() to authenticated;

-- The Google calendar is shared, so a private event never goes there, and one made private later is taken off it
create or replace function private.calendar_note() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_id text := case when tg_op = 'DELETE' then old.id else new.id end;
begin
  if tg_op = 'UPDATE' and (old.title, old.kind, old.who, old.on_date, old.start_time, old.end_time, old.repeats, old.notes, old.skips, old.until, old.only_for)
     is not distinct from (new.title, new.kind, new.who, new.on_date, new.start_time, new.end_time, new.repeats, new.notes, new.skips, new.until, new.only_for)
  then return null; end if;

  if tg_op <> 'DELETE' and new.kind = 'event' and new.on_date is not null and new.only_for is null then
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
