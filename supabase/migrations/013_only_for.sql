-- A profile only one of them can see, like Ben's notes about Bridget. The database itself refuses it to the other person's sign-in.
-- Empty (null) means both can see it, as with the children.
alter table public.kids add column only_for text check (only_for in ('Ben','Bridget'));

create function private.is_for_me(only_for text) returns boolean
language sql stable security definer set search_path = '' as $$
  select only_for is null or exists (
    select 1 from auth.users u join private.family f on f.email = lower(u.email)
    where u.id = (select auth.uid()) and u.email_confirmed_at is not null and f.name = only_for
  );
$$;
revoke all on function private.is_for_me(text) from public, anon;
grant execute on function private.is_for_me(text) to authenticated;

alter policy "family only" on public.kids
  using ((select private.is_family()) and private.is_for_me(only_for))
  with check ((select private.is_family()) and private.is_for_me(only_for));
