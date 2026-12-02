-- Every kept picture is found by its stored path; the link a run kept the old way goes. Production
-- gave each such run the path its link named before this ran, where the file was there.
alter table public.artwork_generations drop column image_url;
comment on table public.artwork_generations is
  'Every Generate image run: the prompt sent and, once kept, where its picture is stored. Runtime data; written by the ai service.';
