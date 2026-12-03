-- Applied to the trini-predict Supabase project as migration "wti_dashboard".
create extension if not exists pg_net with schema extensions;

create table public.wti_polls (
  id bigint generated always as identity primary key,
  t timestamptz not null default now(),
  event_date date not null,
  event text not null,
  spot numeric, spot_stale boolean not null default false,
  mean numeric, median numeric, band_low numeric, band_high numeric, band_prob numeric, gap numeric
);
create index wti_polls_day_t on public.wti_polls (event_date, t);
create table public.wti_ladders (event_date date primary key, event text not null, t timestamptz not null,
                                 ladder jsonb not null, stats jsonb not null);
create table public.wti_settles (event_date date primary key, settle numeric, final boolean not null default false,
                                 checked_at timestamptz not null default now());
create table public.wti_state (id int primary key default 1 check (id = 1), payload jsonb not null default '{}'::jsonb,
                               updated_at timestamptz not null default now());
insert into public.wti_state (id) values (1);

create view public.wti_days with (security_invoker = true) as
  select p.event_date, count(*)::int as n, s.settle, coalesce(s.final, false) as final
  from public.wti_polls p left join public.wti_settles s using (event_date)
  group by p.event_date, s.settle, s.final;

alter table public.wti_polls enable row level security;
alter table public.wti_ladders enable row level security;
alter table public.wti_settles enable row level security;
alter table public.wti_state enable row level security;
create policy "public read" on public.wti_polls   for select to anon, authenticated using (true);
create policy "public read" on public.wti_ladders for select to anon, authenticated using (true);
create policy "public read" on public.wti_settles for select to anon, authenticated using (true);
create policy "public read" on public.wti_state   for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.wti_polls, public.wti_ladders, public.wti_settles, public.wti_state
  from anon, authenticated;

-- every minute: call the wti-poll Edge Function (it enforces the 30 s Kalshi floor itself)
-- select cron.schedule('wti-poll-every-minute', '* * * * *', $$ select net.http_post(
--   url := 'https://<project-ref>.supabase.co/functions/v1/wti-poll',
--   headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer <anon key>'),
--   body := '{}'::jsonb, timeout_milliseconds := 45000) $$);
-- to stop polling:  select cron.unschedule('wti-poll-every-minute');
