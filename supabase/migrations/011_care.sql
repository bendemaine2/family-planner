-- Who has the children each weekday, such as over the school holidays. The people and places named live only here, never in the code.
-- One row for each weekday a plan covers. A weekday with a row and nobody chosen is still to sort. off means nobody is needed, like a public holiday.
create table public.care_days (
  id date primary key,
  note text not null default '' check (char_length(note) <= 60),
  off boolean not null default false
);
-- One row per child per day, so two phones changing different children don't undo each other. id is the day, a space, then the child.
-- kid has no link to kids on purpose: undoing the deletion of a child brings their plan back too.
create table public.care (
  id text primary key,
  day date not null,
  kid text not null,
  who text[] not null default '{}' check (cardinality(who) <= 2 and char_length(array_to_string(who, '')) <= 80),
  book boolean not null default false,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  check (id = to_char(day, 'YYYY-MM-DD') || ' ' || kid)
);
create index care_created_by on public.care (created_by);
create index care_day on public.care (day);
create trigger care_touch before update on public.care for each row execute function private.touch();

alter table public.care_days enable row level security;
alter table public.care enable row level security;
revoke all on public.care_days, public.care from public, anon, authenticated;
grant select, insert, update, delete on public.care_days, public.care to authenticated;
grant all on public.care_days, public.care to service_role;
create policy "family only" on public.care_days for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));
create policy "family only" on public.care for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));

alter publication supabase_realtime add table public.care_days, public.care;
