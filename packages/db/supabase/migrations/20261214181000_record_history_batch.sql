-- A guest's history goes up to the account in batches. Each visit and search went in a request of
-- its own, up to 1,300 at once at a sign-in, before the member saw their history. One call now
-- takes up to 500 entries and says for each whether it was kept, refused (removed or cleared, or
-- history paused) or invalid, so a client keeps only what did not arrive. Each entry goes through
-- record_reading or record_search, so the pause, the owner and what was let go hold as they do
-- one at a time; the single calls stay for the clients that make them.

create function public.record_history_batch(p_visits jsonb default '[]', p_searches jsonb default '[]')
  returns jsonb
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  v jsonb;
  s jsonb;
  visits jsonb := '{}';
  searches jsonb := '{}';
  outcome text;
begin
  if me is null then raise exception 'Sign in to keep a history.' using errcode = '42501'; end if;
  if jsonb_typeof(coalesce(p_visits, '[]')) <> 'array' or jsonb_typeof(coalesce(p_searches, '[]')) <> 'array' then
    raise exception 'visits and searches are lists' using errcode = '22023';
  end if;
  if jsonb_array_length(coalesce(p_visits, '[]')) + jsonb_array_length(coalesce(p_searches, '[]')) > 500 then
    raise exception 'at most 500 entries a call' using errcode = '22023';
  end if;
  if public.history_paused(me) then return jsonb_build_object('paused', true); end if;
  for v in select * from jsonb_array_elements(coalesce(p_visits, '[]')) loop
    begin
      outcome := case when public.record_reading((v->>'id')::uuid, v->>'kind', v->>'ref',
          (v->>'started_at')::timestamptz, (v->>'last_at')::timestamptz, (v->>'seconds')::integer,
          (v->>'progress')::real, v->>'reached', coalesce((v->>'listened')::boolean, false),
          coalesce(v->>'client', 'web'), v->>'began')
        then 'kept' else 'refused' end;
    exception when check_violation or invalid_text_representation or invalid_datetime_format
      or datetime_field_overflow or numeric_value_out_of_range or not_null_violation
      or invalid_parameter_value then
      outcome := 'invalid';
    end;
    if v->>'id' is not null then visits := visits || jsonb_build_object(v->>'id', outcome); end if;
  end loop;
  for s in select * from jsonb_array_elements(coalesce(p_searches, '[]')) loop
    begin
      outcome := case when public.record_search((s->>'id')::uuid, s->>'query', coalesce(s->>'scope', ''),
          (s->>'searched_at')::timestamptz, s->>'opened', coalesce(s->>'client', 'web'))
        then 'kept' else 'refused' end;
    exception when check_violation or invalid_text_representation or invalid_datetime_format
      or datetime_field_overflow or not_null_violation or invalid_parameter_value then
      outcome := 'invalid';
    end;
    if s->>'id' is not null then searches := searches || jsonb_build_object(s->>'id', outcome); end if;
  end loop;
  return jsonb_build_object('paused', false, 'visits', visits, 'searches', searches);
end;
$$;
revoke all on function public.record_history_batch(jsonb, jsonb) from public, anon;
grant execute on function public.record_history_batch(jsonb, jsonb) to authenticated;
comment on function public.record_history_batch(jsonb, jsonb) is 'Up to 500 visits and searches at once, each through record_reading or record_search, with each one''s outcome: kept, refused or invalid; paused, none.';
