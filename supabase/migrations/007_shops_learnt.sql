-- Remember when a person picked the shop themselves, so the reader can learn from it
alter table public.shopping add column chosen boolean not null default false;
alter table private.reader_about add column shops text not null default '' check (char_length(shops) <= 3000);
create or replace function public.reader_start(p_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare used int; a private.reader_about;
begin
  if not (private.is_family() or private.calendar_token_ok(p_token)) then return null; end if;
  select * into a from private.reader_about;
  insert into private.reader_use as u (day, times) values ((now() at time zone 'Australia/Sydney')::date, 1)
    on conflict (day) do update set times = u.times + 1 returning times into used;
  return jsonb_build_object('about', a.about, 'over', used > a.daily_limit, 'shops', a.shops,
    'bought', (select coalesce(jsonb_agg(jsonb_build_object('name', s.name, 'shop', s.shop, 'chosen', s.chosen)), '[]') from
      (select name, shop, chosen from public.shopping where shop <> '' order by chosen desc, updated_at desc limit 150) s),
    'speaker', coalesce((select f.name from private.family f join auth.users u on lower(u.email) = f.email where u.id = (select auth.uid())), ''));
end $$;
revoke all on function public.reader_start(text) from public, anon, authenticated;
grant execute on function public.reader_start(text) to authenticated, service_role;
