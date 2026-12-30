-- Birthdays of family and friends, with present ideas. The children aren't in here: their birthday and ideas stay in kids.
-- When nobody knows the year someone was born, year_known is false and the year in born means nothing.
create function private.me_name() returns text
language sql stable security definer set search_path = '' as $$
  select f.name from auth.users u join private.family f on f.email = lower(u.email)
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
$$;
revoke all on function private.me_name() from public, anon;
grant execute on function private.me_name() to authenticated;

create table public.birthdays (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 60),
  born date,
  year_known boolean not null default true,
  ideas text not null default '' check (char_length(ideas) <= 2000),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index birthdays_created_by on public.birthdays (created_by);
create trigger birthdays_touch before update on public.birthdays for each row execute function private.touch();
alter table public.birthdays enable row level security;
revoke all on public.birthdays from public, anon, authenticated;
grant select, insert, update, delete on public.birthdays to authenticated;
grant all on public.birthdays to service_role;
-- Someone in the family can't see the entry that is about them ("Ben" or "Ben Surname"), so presents stay a surprise.
create policy "family, but not your own" on public.birthdays for all to authenticated
  using ((select private.is_family()) and lower(split_part(trim(name), ' ', 1)) <> lower((select private.me_name())))
  with check ((select private.is_family()) and lower(split_part(trim(name), ' ', 1)) <> lower((select private.me_name())));
alter publication supabase_realtime add table public.birthdays;
