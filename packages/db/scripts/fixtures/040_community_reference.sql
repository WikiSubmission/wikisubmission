-- The areas of the world and the kinds of gathering, the reference rows the communities need
-- and the same in production: the areas as apps/web/lib/areas.ts listed them until 2026-11-11,
-- with the countries each holds, and the three kinds. Production took these rows through
-- pnpm db prod:run from this file; a local database takes them here until its snapshot carries
-- them. A row that exists is left as it is, so an edit made in production is never undone.
insert into public.community_areas (id, title, position, countries) values
  ('united_states', 'United States', 1, '{US,PR,VI,GU,MP,AS}'),
  ('canada', 'Canada', 2, '{CA,GL,PM}'),
  ('united_kingdom', 'United Kingdom', 3, '{GB,IM,JE,GG}'),
  ('turkey', 'Turkey', 4, '{TR}'),
  ('south_america', 'South America', 5, '{BR,AR,CL,CO,PE,VE,EC,BO,PY,UY,GY,SR,GF,FK,MX,BM,GT,BZ,HN,SV,NI,CR,PA,CU,DO,HT,JM,TT,BS,BB,AG,DM,GD,KN,LC,VC,KY,TC,VG,AW,CW,SX,BQ,MQ,GP,BL,MF,AI,MS}'),
  ('europe', 'Europe', 6, '{IE,FR,DE,ES,PT,IT,NL,BE,LU,CH,AT,DK,SE,NO,FI,IS,EE,LV,LT,PL,CZ,SK,HU,RO,BG,GR,HR,SI,BA,RS,ME,MK,AL,XK,MD,UA,BY,RU,MT,CY,AD,MC,SM,VA,LI,FO,GI,AX,SJ,GE,AM,AZ}'),
  ('middle_east', 'Middle East', 7, '{SA,AE,QA,KW,BH,OM,YE,IQ,IR,IL,PS,JO,LB,SY}'),
  ('north_africa', 'North Africa', 8, '{EG,LY,TN,DZ,MA,EH,SD}'),
  ('sub_saharan_africa', 'Sub-Saharan Africa', 9, '{NG,GH,SN,ML,NE,TD,MR,GM,GW,GN,SL,LR,CI,BF,TG,BJ,CM,CF,GQ,GA,CG,CD,AO,ET,ER,DJ,SO,KE,UG,TZ,RW,BI,SS,MZ,MW,ZM,ZW,BW,NA,ZA,LS,SZ,MG,MU,SC,KM,CV,ST,RE,YT,SH}'),
  ('central_asia', 'Central Asia', 10, '{KZ,UZ,TM,KG,TJ,MN,AF}'),
  ('south_asia', 'South Asia', 11, '{IN,PK,BD,LK,NP,BT,MV}'),
  ('east_asia', 'East Asia', 12, '{CN,JP,KR,KP,TW,HK,MO,ID,MY,SG,TH,VN,PH,MM,KH,LA,BN,TL}'),
  ('australia', 'Australia', 13, '{AU,PG,FJ,WS,TO,VU,SB,KI,TV,NR,FM,MH,PW,NC,PF,CK,NU,TK,WF,PN,NF,CX,CC}'),
  ('new_zealand', 'New Zealand', 14, '{NZ}')
on conflict (id) do nothing;

insert into public.community_meetup_kinds (id, title, position) values
  ('friday_prayer', 'Friday prayer', 1),
  ('gathering', 'Gathering', 2),
  ('event', 'Event', 3)
on conflict (id) do nothing;

-- The vicinities: the wider places two or more communities share, each named as people say it.
-- Which communities name one is set on the dashboard, a community at a time.
insert into public.community_vicinities (id, title, position) values
  ('greater-toronto', 'Greater Toronto', 1),
  ('greater-los-angeles', 'Greater Los Angeles', 2)
on conflict (id) do nothing;
