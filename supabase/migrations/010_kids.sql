-- A page for each child. Names, birthdays and sizes live only here, never in the code.
-- facts is a list of {s: section, k: what, v: detail, at: the day it was last checked}
create table public.kids (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 40),
  also text not null default '' check (char_length(also) <= 120),
  born date,
  facts jsonb not null default '[]' check (jsonb_typeof(facts) = 'array' and char_length(facts::text) <= 30000),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index kids_created_by on public.kids (created_by);
create trigger kids_touch before update on public.kids for each row execute function private.touch();
alter table public.kids enable row level security;
revoke all on public.kids from public, anon, authenticated;
grant select, insert, update, delete on public.kids to authenticated;
grant all on public.kids to service_role;
create policy "family only" on public.kids for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));
alter publication supabase_realtime add table public.kids;

-- Which children an event or job is about. Empty (null) means go by the names in its title; a list means a person chose.
alter table public.items add column kids text[];
