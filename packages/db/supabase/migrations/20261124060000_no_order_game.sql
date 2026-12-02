-- The order game (four verses put back in their order) is retired: it was slow to play and did not
-- hold the player. No day and no practice draws an order round any more: a day's draw leaves its
-- order rounds out of the rounds it plays, keeping the rest in their order, and practice never
-- offers one. A day that played six with an order round among them now plays five; its spares
-- stay spares.
--
-- The order rounds already written stay in challenge_rounds, and the kind stays in its check, as
-- does challenge_view's judging of it: a try begun before this keeps what it was dealt, and the
-- history and totals of finished tries still name the rounds they played.

/**
 * A day's rounds, in the order played, the live ones of its own: its first `rounds` but any order
 * round, or null when it holds fewer than `rounds` or none but order rounds.
 */
create or replace function public.challenge_draw(p_day date) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case when cardinality(d.round_ids) >= d.rounds then
    nullif(array(
      select s.id
      from unnest(d.round_ids[1:d.rounds]) with ordinality as s(id, n)
      left join public.challenge_rounds r on r.id = s.id
      where r.kind is distinct from 'order'
      order by s.n), '{}')
  end
  from public.quran_days d
  where d.date = p_day;
$$;

/**
 * Practice: up to `p_count` rounds (at most twenty), as challenge_view shows them before a move,
 * from every live round of a game still played but those a day or try still open holds; of one
 * kind when `p_kind` names it, none of `p_exclude`. For a signed-in player, those due first, then
 * those never played, then the rest; at random within each.
 */
create or replace function public.challenge_practice(
  p_count integer default 10, p_kind text default null, p_exclude uuid[] default '{}'
) returns jsonb
language sql volatile security definer set search_path = '' as $$
  select coalesce(jsonb_agg(public.challenge_view(x.q, '[]'::jsonb) order by x.tier, x.due, x.r), '[]'::jsonb)
  from (
    select q,
      case when h.due_at <= now() then 0 when h.round_id is null then 1 else 2 end as tier,
      case when h.due_at <= now() then h.due_at end as due,
      random() as r
    from public.challenge_rounds q
    left join public.challenge_history h on h.round_id = q.id and h.user_id = auth.uid()
    where q.removed_at is null
      and q.kind <> 'order'
      and (p_kind is null or q.kind = p_kind)
      and not (q.id = any (coalesce(p_exclude, '{}')))
      and not public.challenge_round_open(q.id)
    order by tier, due nulls last, r
    limit greatest(1, least(coalesce(p_count, 10), 20))
  ) x;
$$;
