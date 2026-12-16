-- A document's signatures: only a director signs, as themselves; a signing is kept once; a later
-- text starts with every signature pending; and a stranger reads who signed and nothing else.
-- The accounts are made for the test and rolled back with it.
begin;

insert into auth.users (id, email, aud, role, instance_id) values
  ('00000000-0000-4000-8000-0000000005a1', 'director@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('00000000-0000-4000-8000-0000000005a2', 'admin-signer@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'board', display_name = 'Check Director'
  where id = '00000000-0000-4000-8000-0000000005a1';
update public.profiles set role = 'admin' where id = '00000000-0000-4000-8000-0000000005a2';

do $$
declare
  n integer;
  first timestamptz;
  again timestamptz;
begin
  -- An admin is not a director.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005a2","role":"authenticated"}', true);
  set local role authenticated;
  begin
    perform public.sign_document('check-document', '2026-01-01');
    raise exception 'an admin signed a document';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.document_signatures;
    raise exception 'an account read the signatures table';
  exception when insufficient_privilege then null;
  end;

  -- A director signs, and a second signing keeps the first.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005a1","role":"authenticated"}', true);
  first := public.sign_document('check-document', '2026-01-01');
  again := public.sign_document('check-document', '2026-01-01');
  if first is null or first <> again then raise exception 'a second signing did not keep the first'; end if;
  reset role;
  select count(*) into n from public.document_signatures where document = 'check-document';
  if n <> 1 then raise exception 'expected one signature, found %', n; end if;

  -- A stranger reads the director as signed for that text, and pending for a later one.
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.document_signers('check-document', '2026-01-01')
    where id = '00000000-0000-4000-8000-0000000005a1' and signed_at is not null and name = 'Check Director';
  if n <> 1 then raise exception 'the signature is not read as signed'; end if;
  select count(*) into n from public.document_signers('check-document', '2026-02-01')
    where id = '00000000-0000-4000-8000-0000000005a1' and signed_at is null;
  if n <> 1 then raise exception 'a later text is not pending'; end if;
  select count(*) into n from public.document_signers('check-document', '2026-01-01')
    where id = '00000000-0000-4000-8000-0000000005a2';
  if n <> 0 then raise exception 'an admin is listed among the directors'; end if;
  begin
    perform public.sign_document('check-document', '2026-01-01');
    raise exception 'a stranger signed a document';
  exception when insufficient_privilege then null;
  end;
  reset role;
end $$;
rollback;
