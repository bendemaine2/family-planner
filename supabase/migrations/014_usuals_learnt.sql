-- Remember the days each thing was bought, so the app can work out the usuals by itself
alter table public.shopping
  add column bought_days date[] not null default '{}' check (cardinality(bought_days) <= 20),
  add column not_usual boolean not null default false; -- a person said "not one of our usuals", which wins
update public.shopping set bought_days = array[(bought_at at time zone 'Australia/Sydney')::date] where bought_at is not null;

-- The database keeps the days itself, so it works for both phones, Siri and older copies of the app.
create function private.bought_days() returns trigger language plpgsql set search_path = '' as $$
declare d date;
begin
  new.bought_days := old.bought_days;
  if old.needed and not new.needed and new.bought_at is not null and new.bought_at is distinct from old.bought_at then
    d := (new.bought_at at time zone 'Australia/Sydney')::date;
    if not d = any(new.bought_days) then new.bought_days := (new.bought_days || d)[greatest(1, cardinality(new.bought_days) - 18):]; end if;
  elsif new.needed and not old.needed and old.bought_at > now() - interval '12 hours' and new.bought_at is distinct from old.bought_at then
    new.bought_days := array_remove(new.bought_days, (old.bought_at at time zone 'Australia/Sydney')::date); -- ticked by mistake, then undone
  end if;
  return new;
end $$;
create trigger shopping_bought before update on public.shopping for each row execute function private.bought_days();
