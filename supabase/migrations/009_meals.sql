-- Recipes, and which one is for dinner on which day.
create table public.recipes (
  id text primary key default gen_random_uuid()::text,
  name text not null check (char_length(name) between 1 and 120),
  serves text not null default '' check (char_length(serves) <= 40),
  -- a list of {name, amount, shop, section, staple}. staple means it's probably in the cupboard already.
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array' and octet_length(ingredients::text) <= 30000),
  method text not null default '' check (char_length(method) <= 10000),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index recipes_created_by on public.recipes (created_by);
create trigger recipes_touch before update on public.recipes for each row execute function private.touch();

-- One dinner a day, so the day itself is the id. The title stays if the recipe is deleted, and holds things like "Leftovers".
create table public.meals (
  id date primary key,
  recipe text references public.recipes(id) on delete set null,
  title text not null check (char_length(title) between 1 and 120)
);
create index meals_recipe on public.meals (recipe);

alter table public.recipes enable row level security;
alter table public.meals enable row level security;
revoke all on public.recipes, public.meals from public, anon, authenticated;
grant select, insert, update, delete on public.recipes, public.meals to authenticated;
grant all on public.recipes, public.meals to service_role;
create policy "family only" on public.recipes for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));
create policy "family only" on public.meals for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));

alter publication supabase_realtime add table public.recipes, public.meals;
