-- A document's signatures: only a director signs, as themselves, with a mark and a day; a second
-- signing replaces the first; a director clears them all; a later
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
    perform public.sign_document('check-document', '2026-01-01', 'M1 1 L2 2', '2026-01-02');
    raise exception 'an admin signed a document';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.document_signatures;
    raise exception 'an account read the signatures table';
  exception when insufficient_privilege then null;
  end;

  -- A director signs with a mark and a day, and a second signing replaces the first.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005a1","role":"authenticated"}', true);
  first := public.sign_document('check-document', '2026-01-01', 'M1 1 L2 2', '2026-01-02');
  again := public.sign_document('check-document', '2026-01-01', 'M3 3 L4 4.5', '2026-01-03');
  if first is null or again is null then raise exception 'a signing answered nothing'; end if;
  begin
    perform public.sign_document('check-document', '2026-01-01', '<svg onload=1>', '2026-01-03');
    raise exception 'a mark that is not a path was kept';
  exception when check_violation then null;
  end;
  begin
    perform public.sign_document('check-document', '2026-01-01', null, '2026-01-03');
    raise exception 'a signing without a mark was kept';
  exception when invalid_parameter_value then null;
  end;
  reset role;
  select count(*) into n from public.document_signatures where document = 'check-document';
  if n <> 1 then raise exception 'expected one signature, found %', n; end if;

  -- A stranger reads the director as signed for that text, and pending for a later one.
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.document_signers('check-document', '2026-01-01')
    where id = '00000000-0000-4000-8000-0000000005a1' and signed_at is not null and name = 'Check Director'
      and mark = 'M3 3 L4 4.5' and signed_on = '2026-01-03';
  if n <> 1 then raise exception 'the signature is not read as signed'; end if;
  select count(*) into n from public.document_signers('check-document', '2026-02-01')
    where id = '00000000-0000-4000-8000-0000000005a1' and signed_at is null;
  if n <> 1 then raise exception 'a later text is not pending'; end if;
  select count(*) into n from public.document_signers('check-document', '2026-01-01')
    where id = '00000000-0000-4000-8000-0000000005a2';
  if n <> 0 then raise exception 'an admin is listed among the directors'; end if;
  begin
    perform public.sign_document('check-document', '2026-01-01', 'M1 1 L2 2', '2026-01-02');
    raise exception 'a stranger signed a document';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.clear_document_signatures('check-document');
    raise exception 'a stranger cleared the signatures';
  exception when insufficient_privilege then null;
  end;
  reset role;

  -- An admin cannot clear them; a director can, every text's at once.
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005a2","role":"authenticated"}', true);
  set local role authenticated;
  begin
    perform public.clear_document_signatures('check-document');
    raise exception 'an admin cleared the signatures';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claims', '{"sub":"00000000-0000-4000-8000-0000000005a1","role":"authenticated"}', true);
  n := public.clear_document_signatures('check-document');
  if n <> 1 then raise exception 'expected one signature cleared, found %', n; end if;
  reset role;
  select count(*) into n from public.document_signatures where document = 'check-document';
  if n <> 0 then raise exception 'signatures were left after a clearing'; end if;
end $$;
rollback;
