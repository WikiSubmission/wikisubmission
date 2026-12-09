-- The Canva account the Graphics tool draws with (Draw with Canva). A developer connects it once
-- on the site; Canva then gives the ai service an access token that lasts hours and a refresh
-- token that is spent each time it is used and answered with the next, so the pair cannot live in
-- an environment variable and is kept here, replaced at every refresh. It is sealed by the service
-- with a key the database never holds, so a dump of this row alone signs in to nothing. One row at
-- most. Runtime data: never copied between databases, and no browser reads it.

create table public.canva_connection (
  id boolean primary key default true check (id),
  sealed text not null,
  connected_by uuid references public.profiles (id) on delete set null,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index canva_connection_connected_by on public.canva_connection (connected_by);

comment on table public.canva_connection is
  'The one Canva account the Graphics tool draws with: its access and refresh tokens as the ai service sealed them, who connected it and when, and when the tokens were last replaced.';

alter table public.canva_connection enable row level security;

revoke all on table public.canva_connection from anon, authenticated;
grant all on table public.canva_connection to service_role;
