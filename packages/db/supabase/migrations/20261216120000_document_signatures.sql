-- The directors sign a document the organization stands behind: the bylaws, the Listing standard,
-- and any document after them. A signature is one director's approval of one dated text, so a
-- change to the text, which changes its date, leaves every signature of the new text pending
-- with no row to clear. The site names its documents (`SIGNED_DOCUMENTS`); the database keeps
-- only a key and a date, so a new document needs no migration. A director is an account with the
-- board role, and signs on the dashboard as themselves.

create table public.document_signatures (
  id uuid not null default public.uuid7() primary key,
  document text not null check (document ~ '^[a-z][a-z0-9-]{0,39}$'),
  version date not null,
  signer uuid not null references public.profiles(id) on delete cascade,
  signed_at timestamptz not null default now(),
  unique (document, version, signer)
);
create index document_signatures_signer_idx on public.document_signatures (signer);

comment on table public.document_signatures is 'A director''s approval of one dated text of a document the organization stands behind. Written by sign_document, read by document_signers; no role reads the table itself.';
comment on column public.document_signatures.document is 'The document''s key, as the site names it (bylaws, listings).';
comment on column public.document_signatures.version is 'The date of the text that was signed. A later text has its own signatures.';
comment on column public.document_signatures.signer is 'The director who signed, an account with the board role when it signed.';

alter table public.document_signatures enable row level security;
revoke all on public.document_signatures from anon, authenticated;

/**
 * Who signs a dated text and who has: every director, with the moment each signed or null while
 * theirs is pending, and anyone who signed this text and has since left the board. Public, as the
 * directors and their approval of a governing document are.
 */
create function public.document_signers(p_document text, p_version date)
  returns table(id uuid, name text, signed_at timestamptz)
  language sql stable security definer set search_path = '' as $$
    select p.id, public.account_name(p), s.signed_at
    from public.profiles p
    left join public.document_signatures s
      on s.signer = p.id and s.document = p_document and s.version = p_version
    where p.role = 'board' or s.id is not null
    order by public.account_name(p), p.id;
$$;
revoke all on function public.document_signers(text, date) from public;
grant execute on function public.document_signers(text, date) to anon, authenticated, service_role;
comment on function public.document_signers(text, date) is 'The directors and when each signed one dated text of a document, null while pending. Public.';

/**
 * Signs a dated text as the director asking. A second signing of the same text keeps the first.
 * Answers when it was signed.
 */
create function public.sign_document(p_document text, p_version date)
  returns timestamptz
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  at timestamptz;
begin
  if me is null or not public.has_role('board') then
    raise exception 'Only a director signs a document.' using errcode = '42501';
  end if;
  insert into public.document_signatures (document, version, signer)
    values (p_document, p_version, me)
    on conflict (document, version, signer) do nothing;
  select s.signed_at into at from public.document_signatures s
    where s.document = p_document and s.version = p_version and s.signer = me;
  return at;
end;
$$;
revoke all on function public.sign_document(text, date) from public, anon;
grant execute on function public.sign_document(text, date) to authenticated;
comment on function public.sign_document(text, date) is 'A director signs one dated text of a document as themselves; a second signing keeps the first. Answers when it was signed.';
