-- A provider's name and picture are the provider's to write, so the profile takes them within
-- bounds: the name trimmed and cut at 60, as set_member keeps one, and the picture only as an
-- https address with a host, else none.
create or replace function public.handle_new_user() returns trigger
  language plpgsql security definer set search_path = '' as $$
declare
  picture text := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
begin
  insert into public.profiles (id, email, display_name, avatar_url, providers)
  values (
    new.id,
    new.email,
    left(btrim(coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      split_part(coalesce(new.email, ''), '@', 1)
    )), 60),
    case when length(picture) <= 2048 and picture ~ '^https://[^/?#[:space:]]+([/?#][^[:space:]]*)?$'
      then picture end,
    coalesce(
      (select array_agg(p) from jsonb_array_elements_text(new.raw_app_meta_data -> 'providers') as p),
      '{}'
    )
  )
  on conflict (id) do update set email = excluded.email, providers = excluded.providers;
  return new;
end
$$;
