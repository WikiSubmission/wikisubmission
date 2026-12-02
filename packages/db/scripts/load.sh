#!/usr/bin/env sh
# pnpm db load   loads the local fixtures and runs every database check. It uses an existing
#                content snapshot when available and sample content otherwise. Each file loads
#                in one transaction.
. "$(dirname "$0")/lib.sh"
require_stack

if [ -f "$SNAPSHOT" ]; then
  # The snapshot refuses a database that has not said it is a disposable copy (sync.sh). It is
  # copied in as a replica takes rows: no trigger fires, so a reference row the snapshot does not
  # carry yet does not refuse the rows that name it, and the fixtures restart the change log.
  { echo "SET LOCAL ws.load = 'local'; SET LOCAL session_replication_role = 'replica';"; gunzip -c "$SNAPSHOT"; } | local_psql -1
  echo "load: local content snapshot"
fi

# The reference rows load before sample content, since the sample town names an area.
for file in scripts/fixtures/*.sql; do
  [ -f "$file" ] || continue
  local_psql -1 < "$file"
  echo "load: $file"
done

if [ -f "$SNAPSHOT" ]; then
  # The operator checkout has a Daily reading fixture written for the real Quran text.
  editorial_days=../../deployment/fixtures/060_today.sql
  if [ -f "$editorial_days" ]; then
    local_psql -1 < "$editorial_days"
    echo "load: local editorial days"
  fi
else
  for file in scripts/fixtures/sample/*.sql; do
    local_psql -1 < "$file"
    echo "load: $file"
  done
fi

exec sh scripts/check.sh
