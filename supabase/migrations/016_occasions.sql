-- Other events on the Birthdays page: ones they add (a wedding, say), and present ideas for Mother's and Father's Days.
-- Those days have fixed ids ('uk-mothers' and so on) and no date here, because the app works their dates out.
-- Ideas only one of them can see are a row of their own, with only_for set and the id "<event id>:<name>".
create table public.occasions (
  id text primary key default gen_random_uuid()::text,
  name text not null default '' check (char_length(name) <= 80),
  on_date date,
  yearly boolean not null default false,
  ideas text not null default '' check (char_length(ideas) <= 2000),
  only_for text check (only_for in ('Ben','Bridget')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (only_for is null or right(id, char_length(only_for) + 1) = ':' || only_for)
);
create index occasions_created_by on public.occasions (created_by);
create trigger occasions_touch before update on public.occasions for each row execute function private.touch();
alter table public.occasions enable row level security;
revoke all on public.occasions from public, anon, authenticated;
grant select, insert, update, delete on public.occasions to authenticated;
grant all on public.occasions to service_role;
create policy "family only" on public.occasions for all to authenticated
  using ((select private.is_family()) and (only_for is null or only_for = (select private.me_name())))
  with check ((select private.is_family()) and (only_for is null or only_for = (select private.me_name())));
alter publication supabase_realtime add table public.occasions;
