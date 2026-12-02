-- A picture made in the editor is a tile tone with one of the site's geometry drawings over it,
-- the person's letters over that, or both, at Sarim's request: the glyphs of migration
-- 20261112171953 did not look good. The style the editor keeps is now its tone, its pattern (one
-- of the drawings, or none) and its letters (the first letters of the first and last words of the
-- name, the first alone, or none), never with neither a pattern nor letters, which would be a
-- bare circle. A style kept in the old shape goes (none was made outside a local copy); its
-- picture stays, and the editor opens on its defaults.

update public.profiles set avatar_style = null where avatar_style is not null and avatar_style ? 'mark';

alter table public.profiles drop constraint profiles_avatar_style_shape;
alter table public.profiles add constraint profiles_avatar_style_shape check (
  avatar_style is null or (
    avatar_path is not null
    and jsonb_typeof(avatar_style) = 'object'
    and avatar_style ?& array['tone', 'pattern', 'letters']
    and avatar_style - 'tone' - 'pattern' - 'letters' = '{}'::jsonb
    and avatar_style ->> 'tone' in ('amber', 'indigo', 'plum', 'rose', 'sage', 'teal')
    and avatar_style ->> 'pattern' in ('none', 'star', 'rings', 'rays', 'petals', 'steps', 'waves')
    and avatar_style ->> 'letters' in ('two', 'one', 'none')
    and not (avatar_style ->> 'pattern' = 'none' and avatar_style ->> 'letters' = 'none')
  )
);

comment on column public.profiles.avatar_style is
  'The editor''s settings for a picture made in it, {"tone", "pattern", "letters"}, so the editor reopens on them; null for a photo or none.';
