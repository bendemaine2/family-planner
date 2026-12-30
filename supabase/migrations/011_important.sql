-- Coming up shows only the events Ben and Bridget mark as important. "big" stays as something to look forward to; one event can be both.
alter table public.items add column important boolean not null default false;
