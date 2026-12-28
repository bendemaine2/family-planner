-- The reader turns a typed or spoken sentence into items. These two tables hold what it needs to know about
-- the family (kept here, not in the public code) and count how often it is used, so a fault can't run up a bill.
create table private.reader_about (only_row boolean primary key default true check (only_row), about text not null default '' check (char_length(about) <= 2000), daily_limit int not null default 300);
create table private.reader_use (day date primary key default current_date, times int not null default 0);
insert into private.reader_about default values;
alter table private.reader_about enable row level security;
alter table private.reader_use enable row level security;
revoke all on private.reader_about, private.reader_use from public, anon, authenticated;

-- One call per sentence. Nothing comes back unless a signed-in family member, or our own database, is asking.
create function public.reader_start(p_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare used int; a private.reader_about;
begin
  if not (private.is_family() or private.calendar_token_ok(p_token)) then return null; end if;
  select * into a from private.reader_about;
  insert into private.reader_use as u (day, times) values ((now() at time zone 'Australia/Sydney')::date, 1)
    on conflict (day) do update set times = u.times + 1 returning times into used;
  return jsonb_build_object('about', a.about, 'over', used > a.daily_limit,
    'speaker', coalesce((select f.name from private.family f join auth.users u on lower(u.email) = f.email where u.id = (select auth.uid())), ''));
end $$;
revoke all on function public.reader_start(text) from public, anon, authenticated;
grant execute on function public.reader_start(text) to authenticated, service_role;
