-- The AI limits are an admin's to change, as the dashboard's registry says: the Anthropic limit is
-- org-wide, so a raised cap can take the live assistant down. Developers still read them.
create or replace function public.save_ai_limits(p_patch jsonb)
  returns void
  language plpgsql
  security definer
  set search_path = ''
as $$
declare l public.ai_limits; current_limits record;
begin
  if not public.has_role('admin') then raise exception 'only an admin changes AI limits' using errcode = '42501'; end if;
  if jsonb_typeof(p_patch) <> 'object' or exists (
    select 1 from jsonb_object_keys(p_patch) k where k not in ('guest_messages', 'member_messages',
      'member_deeper', 'guest_per_minute', 'member_per_minute', 'service_answers', 'service_microdollars',
      'guest_overviews', 'service_searches', 'service_overview_microdollars')) then
    raise exception 'invalid limit settings';
  end if;
  -- Serialize saves, including the first one, so separate edits never overwrite one another.
  perform pg_advisory_xact_lock(8273641);
  select * into current_limits from public.ai_limit_settings();
  select * into l from jsonb_populate_record(null::public.ai_limits,
    to_jsonb(current_limits) || p_patch || jsonb_build_object('id', 'default', 'updated_at', now()));
  insert into public.ai_limits select l.* on conflict(id) do update set
    guest_messages = excluded.guest_messages, member_messages = excluded.member_messages,
    member_deeper = excluded.member_deeper, guest_per_minute = excluded.guest_per_minute,
    member_per_minute = excluded.member_per_minute, service_answers = excluded.service_answers,
    service_microdollars = excluded.service_microdollars, guest_overviews = excluded.guest_overviews,
    service_searches = excluded.service_searches,
    service_overview_microdollars = excluded.service_overview_microdollars;
end;
$$;
