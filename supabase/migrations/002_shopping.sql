-- One row per thing we ever buy. Ticking it off keeps the row, so the app remembers which shop it comes from.
create table public.shopping (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 80),
  amount text not null default '' check (char_length(amount) <= 40),
  shop text not null default '' check (char_length(shop) <= 40),
  section text not null default '' check (char_length(section) <= 40),
  usual boolean not null default false,
  needed boolean not null default true,
  bought_at timestamptz,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index shopping_one_of_each on public.shopping (lower(name));
create index shopping_created_by on public.shopping (created_by);
create trigger shopping_touch before update on public.shopping for each row execute function private.touch();

alter table public.shopping enable row level security;
revoke all on public.shopping from public, anon, authenticated;
grant select, insert, update, delete on public.shopping to authenticated;
grant all on public.shopping to service_role;
create policy "family only" on public.shopping for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));

alter publication supabase_realtime add table public.shopping;
