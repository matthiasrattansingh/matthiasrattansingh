-- Travel & Transport markets + a daily ferry question + one more energy market.
-- Facts checked 1 Dec 2026:
--  * PBR permit fee for maxi-taxis doubled from $300 to $600 a quarter from 1 Jan 2026 (Legal Notice No. 475);
--    the Ministry of Works and Transport said no decision had been taken to raise maxi-taxi fares; the PM said
--    there was no justification for a fare increase (Trinidad Guardian / Newsday / Express, Dec 2025 – Jan 2026).
--  * Super gasoline TT$5.97/L after a $1 cut in the October 2025 budget; diesel TT$4.41/L, unchanged since 26 Sep 2022.
--  * PTSC standard San Fernando – Port of Spain fare $4.00; PTSC ran temporary Carnival Monday/Tuesday fares in 2026.
--  * NIDCO water taxi San Fernando – Port of Spain: $15.00 one way.
--  * TTIT withdrew the T&T Spirit from service in late December 2025 for urgent repairs.

alter table public.markets drop constraint if exists markets_category_check;
alter table public.markets add constraint markets_category_check check (category in
  ('CPL Cricket','Weather','Soca & Carnival','Food & Prices','Culture','Energy','Government & Public Life','Travel & Transport'));

insert into public.markets (id, slug, question, category, description, current_yes_price, volume, liquidity_note, opens_at,
  closes_at, resolution_date, resolution_source, resolution_criteria, image_emoji, key_facts, placeholders)
select v.id, v.id, v.question, v.category, v.descr, v.price, v.vol,
       'Prototype market maker: every 10 shares bought moves the price 1c. Play points only.',
       now() - interval '6 days', v.closes::timestamptz, v.resolves::date, v.source, v.crit, v.emoji, v.facts::jsonb, v.ph
from (values
  ('maxi-fare-increase-mar-2027', 'Will the Government approve higher maxi-taxi fares before 1 April 2027?', 'Travel & Transport',
   'Maxi-taxi operators have pushed back since the Priority Bus Route permit fee doubled from $300 to $600 a quarter on 1 January 2026. The Ministry of Works and Transport said no decision had been taken to raise fares, and the Prime Minister said there was no justification for an increase.',
   12, 820, '2027-03-31T23:59:00-04:00', '2027-04-02',
   'Ministry of Works and Transport official announcement, or a Legal Notice published in the Trinidad and Tobago Gazette.',
   'Resolves Yes if, between 1 December 2026 and 11:59 PM on 31 March 2027, the Ministry of Works and Transport officially approves an increase in the regulated fare on any maxi-taxi route (by announcement or Legal Notice). Fare demands or unilateral increases by maxi-taxi associations do not count, and neither do temporary Carnival or holiday surcharges. Resolves No otherwise.',
   '🚐',
   '[{"label":"PBR permit fee","value":"$300 → $600 a quarter from 1 Jan 2026"},{"label":"Ministry (Jan 2026)","value":"No decision to increase maxi-taxi fares"},{"label":"Counts","value":"Official approval of a higher regulated fare on any route"},{"label":"Does not count","value":"Association demands, unilateral hikes, Carnival surcharges"}]',
   '{}'::text[]),
  ('super-gas-above-597-mar-2027', 'Will Super gasoline cost more than TT$5.97 a litre on 31 March 2027?', 'Travel & Transport',
   'Super was cut by $1 a litre in the October 2025 budget to TT$5.97. The Government says it spent about $290 million last fiscal year keeping it there.',
   15, 1340, '2027-03-30T23:59:00-04:00', '2027-04-01',
   'Ministry of Finance / National Petroleum (NP) official retail pump prices.',
   'Resolves Yes if the official retail pump price of Super gasoline in Trinidad and Tobago in force on 31 March 2027 is higher than TT$5.97 per litre. Resolves No if it is TT$5.97 or lower.',
   '⛽',
   '[{"label":"Price now","value":"TT$5.97 per litre (Super)"},{"label":"Last change","value":"Cut by $1 in the October 2025 budget"},{"label":"Check date","value":"31 March 2027"}]',
   array['Confirm at launch from an official notice that Super is TT$5.97 per litre (figure taken from news and fuel-price trackers).']),
  ('diesel-change-jun-2027', 'Will the pump price of diesel change from TT$4.41 a litre before 30 June 2027?', 'Travel & Transport',
   'Diesel — used by most maxi-taxis, trucks and buses — has been TT$4.41 a litre since the last adjustment on 26 September 2022.',
   10, 610, '2027-06-29T23:59:00-04:00', '2027-07-01',
   'Ministry of Finance / National Petroleum (NP) official retail pump prices.',
   'Resolves Yes if the official retail pump price of diesel in Trinidad and Tobago is changed (up or down) from TT$4.41 per litre at any time between 1 December 2026 and 11:59 PM on 30 June 2027. Resolves No if it stays at TT$4.41.',
   '🛻',
   '[{"label":"Price now","value":"TT$4.41 per litre"},{"label":"Unchanged since","value":"26 September 2022"},{"label":"Counts","value":"Any official change, up or down"}]',
   '{}'::text[]),
  ('ptsc-fare-jun-2027', 'Will PTSC raise the standard Port of Spain – San Fernando bus fare above TT$4.00 before 30 June 2027?', 'Travel & Transport',
   'The standard PTSC bus fare between San Fernando and Port of Spain is $4.00. PTSC''s Deluxe Coach ($10) and temporary Carnival fares are separate.',
   9, 450, '2027-06-29T23:59:00-04:00', '2027-07-01',
   'Public Transport Service Corporation (PTSC) official fare announcement / ptsctt.com route fares.',
   'Resolves Yes if PTSC officially raises the standard (non-Deluxe) one-way fare between Port of Spain and San Fernando above TT$4.00, effective on or before 30 June 2027. Temporary Carnival or holiday fares and Deluxe Coach fares do not count. Resolves No otherwise.',
   '🚌',
   '[{"label":"Fare now","value":"TT$4.00 one way"},{"label":"Does not count","value":"Deluxe Coach, temporary Carnival/holiday fares"}]',
   array['Confirm at launch on ptsctt.com that the standard San Fernando – Port of Spain fare is TT$4.00.']),
  ('ptsc-carnival-fares-2027', 'Will PTSC announce temporary fare increases for Carnival Monday and Tuesday 2027?', 'Travel & Transport',
   'PTSC charged temporary higher fares on Carnival Monday and Tuesday 2026 — for example $10 on the San Fernando – Port of Spain express service.',
   72, 930, '2027-02-07T23:59:00-04:00', '2027-02-10',
   'Public Transport Service Corporation (PTSC) official announcement (ptsctt.com or PTSC official social media).',
   'Resolves Yes if PTSC officially announces higher temporary fares on any route for Carnival Monday or Tuesday, 8–9 February 2027, on or before 9 February 2027. Resolves No if no such announcement is made.',
   '🎭',
   '[{"label":"Days","value":"Carnival Monday & Tuesday, 8–9 Feb 2027"},{"label":"Last year","value":"Temporary Carnival fares, e.g. $10 San Fernando – Port of Spain express"}]',
   '{}'::text[]),
  ('water-taxi-fare-jun-2027', 'Will the San Fernando – Port of Spain water taxi cost more than TT$15.00 one way on 30 June 2027?', 'Travel & Transport',
   'NIDCO''s water taxi between San Fernando and Port of Spain costs $15.00 one way.',
   8, 380, '2027-06-29T23:59:00-04:00', '2027-07-01',
   'National Infrastructure Development Company (NIDCO) Water Taxi Service official fares (nidco.co.tt).',
   'Resolves Yes if the official standard one-way adult fare on the NIDCO water taxi between San Fernando and Port of Spain in force on 30 June 2027 is higher than TT$15.00. Resolves No if it is TT$15.00 or lower.',
   '⛴️',
   '[{"label":"Fare now","value":"TT$15.00 one way"},{"label":"Check date","value":"30 June 2027"}]',
   '{}'::text[]),
  ('ferry-vessel-out-holidays-2026', 'Will an inter-island ferry be pulled from service for a full day between 15 December 2026 and 15 January 2027?', 'Travel & Transport',
   'The Christmas and New Year rush is the busiest time on the Trinidad – Tobago sea bridge. In late December 2025, TTIT withdrew the T&T Spirit from service for urgent repairs.',
   40, 1120, '2027-01-15T23:59:00-04:00', '2027-01-17',
   'Trinidad and Tobago Inter-Island Transportation Company (TTIT) official notices (ttitferry.com or TTIT official social media).',
   'Resolves Yes if TTIT officially announces that every scheduled passenger sailing of at least one vessel is cancelled for at least one full calendar day between 15 December 2026 and 15 January 2027 (inclusive). Delays, single cancelled sailings and planned schedule changes announced before 1 December 2026 do not count. Resolves No otherwise.',
   '🚢',
   '[{"label":"Window","value":"15 Dec 2026 – 15 Jan 2027"},{"label":"Counts","value":"A vessel''s sailings all cancelled for a full day"},{"label":"Last year","value":"T&T Spirit withdrawn for repairs, late Dec 2025"}]',
   '{}'::text[]),
  ('brent-dec-avg-above-90', 'Will Brent crude average more than US$90 a barrel in December 2026?', 'Energy',
   'Brent spot was US$91.80 a barrel on Tue 24 Nov 2026 (EIA).',
   55, 870, '2026-12-15T23:59:00-04:00', '2027-01-08',
   'U.S. Energy Information Administration (EIA) — Europe Brent Spot Price FOB, monthly average, series RBRTE (eia.gov/dnav/pet/hist/RBRTEM.htm).',
   'Resolves Yes if the EIA monthly average Europe Brent Spot Price FOB (series RBRTE) for December 2026 is higher than US$90.00 per barrel. Resolves No if it is US$90.00 or lower. Trading closes on 15 December 2026, mid-month.',
   '🛢️',
   '[{"label":"Threshold","value":"US$90.00 monthly average"},{"label":"Recent price","value":"US$91.80/bbl on 24 Nov 2026"},{"label":"Trading closes","value":"15 Dec 2026"}]',
   '{}'::text[])
) as v(id, question, category, descr, price, vol, closes, resolves, source, crit, emoji, facts, ph)
on conflict (id) do nothing;

-- A week of gentle price history for the new markets.
select setseed(0.33);
insert into public.price_history (market_id, t, p)
select m.id, now() - interval '6 days' + interval '6 days' * (g.i / 15.0),
       case when g.i = 15 then m.current_yes_price
            else round(least(97, greatest(3, m.current_yes_price + (random() - 0.5) * 6 * (1 - g.i / 15.0)))::numeric, 1) end
  from public.markets m cross join generate_series(0, 15) g(i)
 where m.id in ('maxi-fare-increase-mar-2027','super-gas-above-597-mar-2027','diesel-change-jun-2027','ptsc-fare-jun-2027',
                'ptsc-carnival-fares-2027','water-taxi-fare-jun-2027','ferry-vessel-out-holidays-2026','brent-dec-avg-above-90');

-- Daily ferry question, added to the daily set.
create or replace function public.create_daily_ferry_market(p_day date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_words text := trim(to_char(p_day, 'FMDay FMDD FMMonth YYYY'));
  v_short text := trim(to_char(p_day, 'Dy FMDD Mon'));
  v_close timestamptz := ((p_day - 1)::text || ' 23:59:00-04')::timestamptz;
  v_id text := 'ferry-cancel-' || p_day;
  -- Busier and more failure-prone around Christmas/New Year and Carnival.
  v_price numeric := case when extract(month from p_day) in (12, 1) then 15 else 10 end;
begin
  if v_close <= now() then return 0; end if;
  insert into public.markets (id, slug, question, category, description, current_yes_price, liquidity_note, opens_at,
      closes_at, resolution_date, resolution_source, resolution_criteria, image_emoji, key_facts, series)
  values (v_id, v_id,
    'Will TTIT cancel any Port of Spain – Scarborough ferry sailing on ' || v_words || '?',
    'Travel & Transport',
    'Daily sea-bridge question for ' || v_short || '. Delays don''t count — only cancelled sailings.',
    v_price, 'Prototype market maker: every 10 shares bought moves the price 1c. Play points only.', now(), v_close, p_day + 1,
    'Trinidad and Tobago Inter-Island Transportation Company (TTIT) official notices (ttitferry.com or TTIT official social media).',
    'Resolves Yes if TTIT officially announces that at least one scheduled passenger sailing between Port of Spain and Scarborough departing on ' || v_words || ' is cancelled (in either direction). A sailing that is delayed or moved but still departs that day does not count. Resolves No otherwise. Trading closes at 11:59 PM the night before.',
    '🚢',
    jsonb_build_array(jsonb_build_object('label','Day','value',v_words), jsonb_build_object('label','Route','value','Port of Spain ⇄ Scarborough (passenger)'), jsonb_build_object('label','Does not count','value','Delays or re-timed sailings that still go that day')),
    'daily-ferry')
  on conflict (id) do nothing;
  if found then
    insert into public.price_history (market_id, p) values (v_id, v_price);
    return 1;
  end if;
  return 0;
end;
$$;
revoke execute on function public.create_daily_ferry_market(date) from public, anon, authenticated;

create or replace function public.daily_maintenance()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := public.tt_today();
  n integer := 0;
begin
  update public.markets set status = 'closed' where status = 'open' and closes_at <= now();
  n := n + public.create_daily_markets(v_today + 1) + public.create_daily_ferry_market(v_today + 1);
  n := n + public.create_daily_markets(v_today + 2) + public.create_daily_ferry_market(v_today + 2);
  return n;
end;
$$;
revoke execute on function public.daily_maintenance() from public, anon, authenticated;

select public.daily_maintenance();
