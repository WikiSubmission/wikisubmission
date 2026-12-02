-- A picture made in the editor is a tile tone and the person's letters alone, at Sarim's request:
-- the patterns of migration 20261112173411 went with the glyphs before them. The style is its tone
-- and its letters, the first letter of the name (`one`, the default, as the monogram now is) or the
-- first letters of its first and last words (`two`). A style kept in an older shape goes (none was
-- made outside a local copy); its picture stays, and the editor opens on its defaults.

update public.profiles set avatar_style = null
  where avatar_style is not null and (avatar_style ? 'mark' or avatar_style ? 'pattern');

alter table public.profiles drop constraint profiles_avatar_style_shape;
alter table public.profiles add constraint profiles_avatar_style_shape check (
  avatar_style is null or (
    avatar_path is not null
    and jsonb_typeof(avatar_style) = 'object'
    and avatar_style ?& array['tone', 'letters']
    and avatar_style - 'tone' - 'letters' = '{}'::jsonb
    and avatar_style ->> 'tone' in ('amber', 'indigo', 'plum', 'rose', 'sage', 'teal')
    and avatar_style ->> 'letters' in ('one', 'two')
  )
);

comment on column public.profiles.avatar_style is
  'The editor''s settings for a picture made in it, {"tone", "letters"}, so the editor reopens on them; null for a photo or none.';
