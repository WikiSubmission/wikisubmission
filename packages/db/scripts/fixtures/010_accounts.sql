-- Three sample accounts below admin, so the Members page lists more than the person signed in.
-- They have no provider identity, so nobody can sign in as one. Your own account comes from
-- signing in, and its role from pnpm db role.
insert into auth.users (id, email, aud, role, instance_id, raw_user_meta_data) values
  ('00000000-0000-4000-8000-0000000000f1', 'reader@fixture.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000', '{"full_name": "Sample Reader"}'),
  ('00000000-0000-4000-8000-0000000000f2', 'contributor@fixture.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000', '{"full_name": "Sample Contributor"}'),
  ('00000000-0000-4000-8000-0000000000f3', 'developer@fixture.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000', '{"full_name": "Sample Developer"}')
on conflict (id) do nothing;

update public.profiles set role = 'contributor'
  where id = '00000000-0000-4000-8000-0000000000f2' and role = 'member';
update public.profiles set role = 'developer'
  where id = '00000000-0000-4000-8000-0000000000f3' and role = 'member';
