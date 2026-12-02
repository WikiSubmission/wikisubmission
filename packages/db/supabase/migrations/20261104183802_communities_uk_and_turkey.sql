-- The United Kingdom and Turkey stand as areas of their own, as the United States and Canada do,
-- rather than within Europe and the Middle East (apps/web/lib/areas.ts names them).
alter table public.communities drop constraint communities_area_check;
alter table public.communities add constraint communities_area_check check (area in (
  '', 'united_states', 'canada', 'united_kingdom', 'turkey', 'south_america', 'europe',
  'middle_east', 'north_africa', 'sub_saharan_africa', 'central_asia', 'south_asia', 'east_asia',
  'australia', 'new_zealand'));

-- The communities already in those countries are content, moved into them with pnpm db prod:run;
-- until then Europe and the Middle East still hold them.

-- Whoever keeps Europe's or the Middle East's communities keeps those countries' still: the new
-- areas join their grants.
insert into public.contribution_grants (profile_id, concern, scope, granted_by, created_at)
select profile_id, concern, case scope when 'europe' then 'united_kingdom' else 'turkey' end,
  granted_by, created_at
from public.contribution_grants
where concern = 'communities' and scope in ('europe', 'middle_east')
on conflict do nothing;

create or replace function public.contribution_scope_ok(p_concern text, p_scope text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_scope, '') = '' or case p_concern
    -- The areas communities_area_check allows, as apps/web/lib/areas.ts names them.
    when 'communities' then p_scope = any (array[
      'united_states', 'canada', 'united_kingdom', 'turkey', 'south_america', 'europe',
      'middle_east', 'north_africa', 'sub_saharan_africa', 'central_asia', 'south_asia',
      'east_asia', 'australia', 'new_zealand'
    ])
    when 'quran-translations' then exists (
      select 1 from information_schema.columns c
      where c.table_schema = 'public' and c.table_name = 'quran_verses' and c.column_name = p_scope
        and c.data_type = 'text' and c.column_name not in ('verse_id', 'arabic', 'arabic_clean', 'transliterated')
    )
    else false
  end;
$$;
