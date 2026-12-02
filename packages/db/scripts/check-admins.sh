#!/usr/bin/env sh
# Two admins demoting each other at the same moment: exactly one is refused, so an admin is
# always left. Two sessions, so two committed test accounts, removed at the end (a rollback
# cannot span sessions), and any other admin or board member stepped down for the test and put back after. The
# role changes the test makes are removed with them.
. "$(dirname "$0")/lib.sh"

a=00000000-0000-4000-8000-00000000000a
b=00000000-0000-4000-8000-00000000000b
tmp=$(mktemp -d)
# Every other account at admin or above (a board member counts), with its role to put back.
others=$(local_psql -At -c "select string_agg(format('(%L::uuid, %L::public.app_role)', id, role), ',') from public.profiles where public.role_rank(role) >= public.role_rank('admin') and id not in ('$a', '$b')")
# The newest role change now; keys are time-ordered, so what the check writes later sorts past it.
before=$(local_psql -At -c "select coalesce((select id::text from public.role_changes order by id desc limit 1), '00000000-0000-0000-0000-000000000000')")

cleanup() {
  local_psql -c "delete from auth.users where id in ('$a', '$b')" >/dev/null
  [ -z "$others" ] || local_psql -c "update public.profiles p set role = o.role from (values $others) o(id, role) where p.id = o.id" >/dev/null
  local_psql -c "delete from public.role_changes where id > '$before'::uuid" >/dev/null
  rm -rf "$tmp"
}
trap cleanup EXIT

local_psql >/dev/null <<SQL
insert into auth.users (id, email, aud, role, instance_id) values
  ('$a', 'admin-a@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000'),
  ('$b', 'admin-b@check.local', 'authenticated', 'authenticated', '00000000-0000-0000-0000-000000000000');
update public.profiles set role = 'admin' where id in ('$a', '$b');
SQL
[ -z "$others" ] || local_psql -c "update public.profiles p set role = 'member' from (values $others) o(id, role) where p.id = o.id" >/dev/null

# The lock keep_an_admin takes, as pg_locks shows a 64-bit advisory key: its high and low halves.
held="select count(*) from pg_locks l, (select hashtext('public.profiles.keep_an_admin')::bigint as k) h
  where l.locktype = 'advisory' and l.granted and l.objsubid = 1
    and l.classid = ((h.k >> 32) & 4294967295)::oid and l.objid = (h.k & 4294967295)::oid"

# The first session demotes a and holds its transaction, and so the lock, open.
local_psql -c "begin" -c "update public.profiles set role = 'member' where id = '$a'" \
  -c "select pg_sleep(3)" -c "commit" >"$tmp/a" 2>&1 &
first=$!

# The second starts only once the first holds the lock, so the two overlap whatever the machine's
# speed, and a demotion that took no lock fails here rather than passing by turns.
tries=0
until [ "$(local_psql -At -c "$held")" -ge 1 ]; do
  tries=$((tries + 1))
  if [ "$tries" -gt 50 ]; then
    wait $first || true
    echo "check: admins: the first demotion took no lock in 5 seconds" >&2
    cat "$tmp/a" >&2
    exit 1
  fi
  sleep 0.1
done

# The second demotes b, which must wait for the first to commit and then be refused. It reports
# how long it waited and why it was refused, rather than failing, so the output can be read.
local_psql >"$tmp/b" 2>&1 <<SQL || true
do \$\$
declare
  started timestamptz := clock_timestamp();
begin
  begin
    update public.profiles set role = 'member' where id = '$b';
  exception when raise_exception then
    raise notice 'refused: %', sqlerrm;
  end;
  raise notice 'waited % seconds', round(extract(epoch from clock_timestamp() - started), 1);
end
\$\$;
SQL
wait $first || true

left=$(local_psql -At -c "select count(*) from public.profiles where role = 'admin' and id in ('$a', '$b')")
if [ "$left" != "1" ]; then
  echo "check: admins: two demotions at once left $left admins, not one" >&2
  cat "$tmp/a" "$tmp/b" >&2
  exit 1
fi
grep -q "the last admin cannot be demoted" "$tmp/a" "$tmp/b" || {
  echo "check: admins: neither demotion was refused by keep_an_admin" >&2
  cat "$tmp/a" "$tmp/b" >&2
  exit 1
}
waited=$(sed -n 's/.*waited \([0-9.]*\) seconds.*/\1/p' "$tmp/b")
case "$waited" in
  ""|0|0.*)
    echo "check: admins: the second demotion did not wait for the first (waited ${waited:-no time})" >&2
    cat "$tmp/a" "$tmp/b" >&2
    exit 1
    ;;
esac
