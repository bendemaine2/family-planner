-- Let things repeat every day
alter table public.items drop constraint items_repeats_check;
alter table public.items add constraint items_repeats_check check (repeats in ('','1','7','14','m','y'));
