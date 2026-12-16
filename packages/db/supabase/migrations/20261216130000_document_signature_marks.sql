-- A signature is drawn, and dated by its signer: the mark a director makes with a pointer, kept
-- as the path it traced so it prints in the page's ink in either appearance, and the day the
-- director says they signed. A director may sign a text again, which replaces the mark and the
-- day. The directors can also clear a document's signatures, every text's, to sign afresh.

alter table public.document_signatures
  add column mark text check (mark is null or (length(mark) between 4 and 20000 and mark ~ '^[ML0-9 .]+$')),
  add column signed_on date;

comment on column public.document_signatures.mark is 'The drawn signature as an SVG path of moves and lines in a 300 by 100 box; null for a signing made before marks were kept.';
comment on column public.document_signatures.signed_on is 'The day the director gave for the signing; null for a signing made before days were given, which shows the day it was recorded.';

drop function public.document_signers(text, date);
/**
 * Who signs a dated text and who has: every director, with the moment each signed or null while
 * theirs is pending, the mark they drew and the day they gave, and anyone who signed this text
 * and has since left the board. Public, as the directors and their approval of a governing
 * document are.
 */
create function public.document_signers(p_document text, p_version date)
  returns table(id uuid, name text, signed_at timestamptz, mark text, signed_on date)
  language sql stable security definer set search_path = '' as $$
    select p.id, public.account_name(p), s.signed_at, s.mark, s.signed_on
    from public.profiles p
    left join public.document_signatures s
      on s.signer = p.id and s.document = p_document and s.version = p_version
    where p.role = 'board' or s.id is not null
    order by public.account_name(p), p.id;
$$;
revoke all on function public.document_signers(text, date) from public;
grant execute on function public.document_signers(text, date) to anon, authenticated, service_role;
comment on function public.document_signers(text, date) is 'The directors and when each signed one dated text of a document, with the mark each drew and the day each gave; null while pending. Public.';

drop function public.sign_document(text, date);
/**
 * Signs a dated text as the director asking, with the mark they drew and the day they give. A
 * second signing of the same text replaces the first. Answers when it was recorded.
 */
create function public.sign_document(p_document text, p_version date, p_mark text, p_signed_on date)
  returns timestamptz
  language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := auth.uid();
  at timestamptz;
begin
  if me is null or not public.has_role('board') then
    raise exception 'Only a director signs a document.' using errcode = '42501';
  end if;
  if p_mark is null or p_signed_on is null then
    raise exception 'A signature needs its mark and its day.' using errcode = '22023';
  end if;
  insert into public.document_signatures (document, version, signer, mark, signed_on)
    values (p_document, p_version, me, p_mark, p_signed_on)
    on conflict (document, version, signer)
    do update set mark = excluded.mark, signed_on = excluded.signed_on, signed_at = now()
    returning signed_at into at;
  return at;
end;
$$;
revoke all on function public.sign_document(text, date, text, date) from public, anon;
grant execute on function public.sign_document(text, date, text, date) to authenticated;
comment on function public.sign_document(text, date, text, date) is 'A director signs one dated text of a document as themselves, with a drawn mark and the day they give; a second signing replaces the first. Answers when it was recorded.';

/**
 * Clears every signature of a document, each of its texts, so the directors sign afresh. Any
 * director may. Answers how many were cleared.
 */
create function public.clear_document_signatures(p_document text)
  returns integer
  language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  if auth.uid() is null or not public.has_role('board') then
    raise exception 'Only a director clears a document''s signatures.' using errcode = '42501';
  end if;
  delete from public.document_signatures where document = p_document;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.clear_document_signatures(text) from public, anon;
grant execute on function public.clear_document_signatures(text) to authenticated;
comment on function public.clear_document_signatures(text) is 'A director clears every signature of a document, each of its texts. Answers how many were cleared.';
