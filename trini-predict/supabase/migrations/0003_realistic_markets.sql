-- Make the seed markets realistic (checked 1 Dec 2026) and remove E2E test data.
-- Sources checked:
--  * FY2027 Appropriation Bill passed the House 28–12 and the Senate on Mon 26 Oct 2026 (TTT News; ttparliament.org Senate Hansard 2026-10-26).
--  * Road March 2026: Machel Montano "Encore" (171 plays) ahead of Voice "Cyah Behave" (127) and Bunji Garlin "Still a Road Man" (97) — Trinidad Guardian, 18 Feb 2026.
--  * Doubles: standard price moved from $5 to $6 in 2021–22; vendors said "doubles is still $6" in 2024 (Trinidad Express).
--  * EIA daily spot: Brent (RBRTE) US$91.80 and Henry Hub (RNGWHHD) US$3.30 on Tue 24 Nov 2026.
--  * CPL 2026 ran 7 Aug – 20 Sep 2026; Guyana Amazon Warriors knocked TKR out on 11 Sep 2026 (Guyana Chronicle). TKR won CPL 2025.
--  * Last T&T general election: 28 April 2025.

begin;

-- ---------------------------------------------------------------- 1. remove E2E test data
delete from public.markets where id like 'will-trinbago-knight-riders-beat-e2e-test-xi%';
delete from public.profiles where display_name in ('E2E Player', 'E2E Admin');
delete from auth.users where email in ('e2e-player@trini-predict.test', 'e2e-admin@trini-predict.test');
update public.markets m set current_yes_price = s.current_yes_price, volume = s.volume, status = s.status
  from public._e2e_snapshot s where s.id = m.id;
delete from public.price_history where id between 577 and 582;
-- Seed timestamps were written for 09:00 TT time on 1 Dec; move them 12h earlier so none are in the future.
update public.price_history set t = t - interval '12 hours' where id <= 576;
update public.trades set created_at = created_at - interval '12 hours'
 where user_id in (select id from public.profiles where is_demo);
update public.markets set opens_at = opens_at - interval '12 hours'
 where opens_at > now() and id in (select id from public._e2e_snapshot);

drop table public._e2e_snapshot;

-- ---------------------------------------------------------------- 2. budget: the FY2027 bill already passed -> FY2028 timing market
update public.profiles p set play_balance = p.play_balance + x.cost
  from (select user_id, sum(total_cost) cost from public.trades where market_id = 'budget-before-carnival' group by user_id) x
 where p.id = x.user_id;
delete from public.markets where id = 'budget-before-carnival';

insert into public.markets (id, slug, question, category, description, current_yes_price, volume, liquidity_note, opens_at, closes_at,
  resolution_date, resolution_source, resolution_criteria, image_emoji, key_facts, placeholders)
values ('budget-fy2028-by-october', 'budget-fy2028-by-october',
  'Will Parliament pass the 2027/2028 national budget by 31 October 2027?',
  'Government & Public Life',
  'A process-and-timing market about when a public step happens — not about which party or person is right. Recent record: the FY2027 Appropriation Bill passed the House of Representatives 28–12 and was then passed by the Senate on Monday 26 October 2026.',
  74, 640, 'Prototype market maker: every 10 shares bought moves the price 1c. Play points only.',
  '2026-11-02T08:00:00-04:00', '2027-10-31T23:59:00-04:00', '2027-11-02',
  'Parliament of the Republic of Trinidad and Tobago — official bill status and Hansard for the Appropriation (Financial Year 2028) Bill (ttparliament.org).',
  'Budget cycle: Fiscal Year 2028 (1 October 2027 – 30 September 2028). Passing step that counts: the Appropriation (Financial Year 2028) Bill is passed by BOTH the House of Representatives and the Senate. Resolves Yes if the Senate passage (the second House) happens on or before 11:59 PM on Sunday 31 October 2027. Resolves No if it has not happened by then, including if the budget is delayed by a dissolution of Parliament. Trading closes as soon as the official record shows the step completed.',
  '📜',
  '[{"label":"Budget cycle","value":"FY2028 (Oct 2027 – Sep 2028)"},{"label":"Passing step","value":"Appropriation Bill passed in both Houses"},{"label":"Deadline","value":"11:59 PM, Sunday 31 October 2027"},{"label":"Last year","value":"FY2027 bill passed the Senate on Mon 26 Oct 2026"}]'::jsonb,
  '{}');
select setseed(0.17);
insert into public.price_history (market_id, t, p)
select 'budget-fy2028-by-october', timestamptz '2026-11-02 08:00-04' + (now() - timestamptz '2026-11-02 08:00-04') * (g.i / 31.0),
       case when g.i = 31 then 74 else round((70 + 4 * (g.i / 31.0) + (random() - 0.5) * 5)::numeric, 1) end
  from generate_series(0, 31) g(i);

-- ---------------------------------------------------------------- 3. Soca: artist-level Road March 2027 event (2027 contenders not yet known)
update public.market_events set
  title = 'Which Soca artist will win Road March 2027?',
  description = 'One Yes/No market per artist. "Biggest song of the year" here means the official Road March: the song played most often by bands crossing the judging points on Carnival Monday and Tuesday (8–9 February 2027).',
  resolution_criteria = 'Resolves to the lead artist of the song officially declared Road March winner for Carnival 2027 (8–9 February 2027). That artist''s market resolves Yes and every other market resolves No. If the winning song''s lead artist is not Machel Montano, Voice, Bunji Garlin or Kes, the "Any other artist" market resolves Yes. A credited featured artist does not count as the lead artist.',
  resolution_source = 'The official Road March 2027 result announced by the National Carnival Commission of Trinidad and Tobago (NCC), as reported on Ash Wednesday 10 February 2027 or the official announcement date.',
  resolution_date = '2027-02-12',
  note = 'Last year: Machel Montano won Road March 2026 with "Encore" (171 plays), ahead of Voice''s "Cyah Behave" (127) and Bunji Garlin''s "Still a Road Man" (97). It was Montano''s record 12th Road March title.',
  placeholders = '{}'
where id = 'road-march-2027';

update public.markets m set
  question = v.question, outcome_label = v.label, current_yes_price = v.price, image_emoji = v.emoji, placeholders = '{}',
  description = v.descr,
  resolution_source = 'The official Road March 2027 result announced by the National Carnival Commission of Trinidad and Tobago (NCC).',
  resolution_criteria = v.crit || ' "Biggest" is defined only by the official Road March result — not by opinion, streams, or social media debate.',
  key_facts = v.facts::jsonb
from (values
  ('road-march-song-a', 'Machel Montano', 'Will Machel Montano win Road March 2027?', 36, '👑',
   'Won Road March 2026 with "Encore" — his record 12th title.',
   'Resolves Yes if the song officially declared Road March 2027 has Machel Montano as its lead artist. Resolves No otherwise.',
   '[{"label":"Road March titles","value":"12 (record)"},{"label":"2026","value":"Won with \"Encore\" — 171 plays"}]'),
  ('road-march-song-b', 'Voice (Aaron St Louis)', 'Will Voice win Road March 2027?', 27, '🎤',
   'Runner-up in 2026 with "Cyah Behave" (127 plays).',
   'Resolves Yes if the song officially declared Road March 2027 has Voice (Aaron St Louis) as its lead artist. Resolves No otherwise.',
   '[{"label":"2026","value":"2nd with \"Cyah Behave\" — 127 plays"}]'),
  ('road-march-song-c', 'Bunji Garlin', 'Will Bunji Garlin win Road March 2027?', 11, '🔥',
   'Third in 2026 with "Still a Road Man" (97 plays).',
   'Resolves Yes if the song officially declared Road March 2027 has Bunji Garlin as its lead artist. Resolves No otherwise.',
   '[{"label":"2026","value":"3rd with \"Still a Road Man\" — 97 plays"}]'),
  ('road-march-song-d', 'Kes', 'Will Kes win Road March 2027?', 7, '🌴',
   'Kes the Band frontman Kees Dieffenthaller.',
   'Resolves Yes if the song officially declared Road March 2027 has Kes (Kees Dieffenthaller / Kes the Band) as its lead artist. Resolves No otherwise.',
   '[]'),
  ('road-march-song-e', 'Any other artist', 'Will Road March 2027 go to an artist other than Machel Montano, Voice, Bunji Garlin or Kes?', 22, '✨',
   'Covers every other lead artist — including new names and 2027 breakout songs.',
   'Resolves Yes if the lead artist of the song officially declared Road March 2027 is not Machel Montano, Voice, Bunji Garlin or Kes. Resolves No if it is one of them.',
   '[]')
) as v(id, label, question, price, emoji, descr, crit, facts)
where m.id = v.id;

-- ---------------------------------------------------------------- 4. Doubles: realistic TT$6.00 benchmark
update public.markets set
  question = 'Will the price of a doubles in Port of Spain be higher than TT$6.00 on Friday 8 January 2027?',
  description = 'An observed street-price market. A standard doubles moved from $5 to $6 in 2021–22, and vendors were still holding at $6 in 2024 despite higher costs. Will the middle price at three named Port of Spain vendors be above $6 on the check date?',
  resolution_criteria = replace(resolution_criteria, 'TT$10.00', 'TT$6.00'),
  current_yes_price = 31,
  price_check = jsonb_set(price_check, '{benchmarkTT}', '6'),
  key_facts = '[{"label":"Benchmark","value":"TT$6.00 — the standard price since 2021–22"},{"label":"Check date","value":"Friday 8 January 2027 (first Friday after 30 days, skipping New Year''s Day)"},{"label":"Method","value":"Median of 3 named vendors'' prices"}]'::jsonb,
  placeholders = array['Name Vendor 1, Vendor 2 and Vendor 3 (real vendor names and locations in Port of Spain) in Admin, and confirm at launch that TT$6.00 is still their standard price. Do not resolve this market until the vendors are named.'],
  admin_note = 'Vendors must be named before the check date.'
where id = 'doubles-above-10';

-- ---------------------------------------------------------------- 5. Weather
update public.markets set
  resolution_criteria = 'Resolves Yes if the Trinidad and Tobago Meteorological Service December 2026 climate summary reports Piarco''s mean air temperature for December 2026 as above the 1991–2020 December normal (a positive anomaly). Resolves No if it is equal to or below the normal. Trading closes on 15 December 2026, mid-month.',
  key_facts = '[{"label":"Period","value":"1–31 December 2026"},{"label":"Station","value":"Piarco International Airport"},{"label":"Threshold","value":"TTMS 1991–2020 December normal (positive anomaly = Yes)"}]'::jsonb,
  placeholders = '{}'
where id = 'hotter-december';
update public.markets set placeholders = '{}' where id in ('pos-rain-saturday');
update public.markets set placeholders = '{}', current_yes_price = 24 where id = 'carnival-monday-rain';

-- ---------------------------------------------------------------- 6. Energy: free public EIA daily series
update public.markets set
  description = 'Europe Brent spot price, start vs end of December 2026. Latest before this market opened: US$91.80 a barrel on Tue 24 Nov 2026.',
  resolution_source = 'U.S. Energy Information Administration (EIA) — Europe Brent Spot Price FOB, daily, series RBRTE (eia.gov/dnav/pet/hist/RBRTED.htm).',
  resolution_criteria = 'Compare the EIA Europe Brent Spot Price FOB (series RBRTE, US$ per barrel) for Tuesday 1 December 2026 with the value for the last date in December 2026 that EIA publishes. Resolves Yes if the end-of-month price is higher. Resolves No if it is equal to or lower. EIA publishes with a short delay, so the result is checked after EIA has posted the late-December values. Admin records both prices and both dates in the resolution note.',
  resolution_date = '2027-01-08',
  key_facts = '[{"label":"Benchmark","value":"EIA Europe Brent Spot Price FOB (RBRTE)"},{"label":"Start date","value":"Tue 1 December 2026"},{"label":"End date","value":"Last December 2026 date published by EIA"},{"label":"Recent price","value":"US$91.80/bbl on 24 Nov 2026"},{"label":"Ties","value":"Equal price resolves No"}]'::jsonb,
  placeholders = '{}'
where id = 'brent-december-2026';

update public.markets set
  description = 'Henry Hub natural gas spot price, from 1 December 2026 to Carnival Monday. Latest before this market opened: US$3.30 per MMBtu on Tue 24 Nov 2026.',
  resolution_source = 'U.S. Energy Information Administration (EIA) — Henry Hub Natural Gas Spot Price, daily, series RNGWHHD (eia.gov/dnav/ng/hist/rngwhhdD.htm).',
  resolution_criteria = 'Uses one benchmark only: the EIA Henry Hub Natural Gas Spot Price (series RNGWHHD, US$ per MMBtu). Compare the value for the start date, Tuesday 1 December 2026, with the value for the last date on or before Carnival Monday, Monday 8 February 2027, that EIA publishes. Resolves Yes if the end price is higher. Resolves No if it is equal to or lower. Admin records both prices and both dates in the resolution note.',
  resolution_date = '2027-02-17',
  key_facts = '[{"label":"Benchmark","value":"EIA Henry Hub Natural Gas Spot (RNGWHHD)"},{"label":"Start date","value":"Tue 1 December 2026"},{"label":"End date","value":"Last EIA value on or before Mon 8 February 2027 (Carnival Monday)"},{"label":"Recent price","value":"US$3.30/MMBtu on 24 Nov 2026"},{"label":"Ties","value":"Equal price resolves No"}]'::jsonb,
  placeholders = '{}'
where id = 'natgas-carnival';

-- ---------------------------------------------------------------- 7. CPL context
update public.markets set
  description = 'Trinbago Knight Riders'' first CPL 2027 match. TKR won CPL 2025, then were knocked out of CPL 2026 by Guyana Amazon Warriors (six-wicket defeat at Providence, 11 September 2026).',
  placeholders = array['CPL 2027 fixtures are not out yet (the 2024 and 2025 schedules were published in March–April). Set the opponent, date, venue and start time, and move the closing time to the first ball, once announced.'],
  admin_note = 'Update to the real fixture once the CPL 2027 schedule is published.'
where id = 'tkr-next-match';
update public.markets set
  description = 'Whether TKR reach the CPL 2027 playoffs. TKR won CPL 2025; in CPL 2026 (7 Aug – 20 Sep) they were knocked out by Guyana Amazon Warriors on 11 September.',
  placeholders = array['CPL 2027 dates are not out yet: set the closing date to the end of the league stage once the schedule is published.'],
  admin_note = 'Update dates once the CPL 2027 schedule is published.', current_yes_price = 62
where id = 'tkr-playoffs';
update public.markets set
  placeholders = array['CPL 2027 Queen''s Park Oval fixtures are not out yet: set the closing date to the start of the last Oval match once announced.'],
  admin_note = 'Update dates once the CPL 2027 schedule is published.'
where id = 'qpo-rain-off';

-- ---------------------------------------------------------------- 8. Culture & government context
update public.markets set
  description = 'The next men''s FIFA World Cup is 2030. Trinidad & Tobago''s only World Cup finals appearance was Germany 2006.',
  current_yes_price = 9
where id = 'tt-world-cup-2030';
update public.markets set
  description = 'Only about whether an election is officially called in calendar year 2027 — not about who would win. The last general election was held on 28 April 2025, so the next one is not due until around 2030.',
  current_yes_price = 4,
  placeholders = '{}'
where id = 'election-called-2027';

-- New price point for every market whose price was changed above.
insert into public.price_history (market_id, t, p)
select id, now(), current_yes_price from public.markets
 where id in ('road-march-song-a','road-march-song-b','road-march-song-c','road-march-song-d','road-march-song-e',
              'doubles-above-10','carnival-monday-rain','tkr-playoffs','tt-world-cup-2030','election-called-2027');

commit;
