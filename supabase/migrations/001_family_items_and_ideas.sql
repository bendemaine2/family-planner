create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table private.family (
  email text primary key check (email = lower(email)),
  name text not null unique
);
alter table private.family enable row level security;
revoke all on private.family from public, anon, authenticated;

-- True only for a signed-in person whose confirmed email is on the family list
create function private.is_family() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    join private.family f on f.email = lower(u.email)
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null
  );
$$;
revoke all on function private.is_family() from public, anon;
grant execute on function private.is_family() to authenticated;

create function private.touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- Events and jobs live together in this one table
create table public.items (
  id text primary key default gen_random_uuid()::text,
  title text not null check (char_length(title) between 1 and 200),
  kind text not null default 'job' check (kind in ('job','event')),
  who text not null default '' check (who in ('','Ben','Bridget','Both')),
  on_date date,
  start_time time,
  end_time time,
  repeats text not null default '' check (repeats in ('','7','14','m','y')),
  do_first boolean not null default false,
  notes text not null default '' check (char_length(notes) <= 2000),
  done_at timestamptz,
  done_on date[] not null default '{}',
  skips date[] not null default '{}',
  said text check (char_length(said) <= 2000),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint time_needs_day check (start_time is null or on_date is not null),
  constraint end_needs_start check (end_time is null or start_time is not null),
  constraint repeat_needs_day check (repeats = '' or on_date is not null)
);
create index items_on_date on public.items (on_date);
create index items_created_by on public.items (created_by);
create trigger items_touch before update on public.items for each row execute function private.touch();

-- Suggestions for changing the app, kept away from the jobs
create table public.ideas (
  id text primary key default gen_random_uuid()::text,
  idea text not null check (char_length(idea) between 1 and 2000),
  status text not null default 'new' check (status in ('new','doing','done','no')),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ideas_created_by on public.ideas (created_by);
create trigger ideas_touch before update on public.ideas for each row execute function private.touch();

alter table public.items enable row level security;
alter table public.ideas enable row level security;
revoke all on public.items, public.ideas from public, anon, authenticated;
grant select, insert, update, delete on public.items, public.ideas to authenticated;
grant all on public.items, public.ideas to service_role;

create policy "family only" on public.items for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));
create policy "family only" on public.ideas for all to authenticated
  using ((select private.is_family())) with check ((select private.is_family()));

alter publication supabase_realtime add table public.items, public.ideas;
