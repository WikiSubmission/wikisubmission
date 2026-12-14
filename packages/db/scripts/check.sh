#!/usr/bin/env sh
# pnpm db check [name...]   runs the checks against the local database, all of them by default:
#                           privileges, policies, communities, contributions,
#                           names, audit, revisions, search, suggestions, content, ai, delete-account, quran-data, music, ai-chats, pictures and avatars (SQL, in scripts/sql) and admins (a shell
#                           script, since it needs two sessions).
. "$(dirname "$0")/lib.sh"
require_stack

names=${*:-$ALL_CHECKS}
for name in $names; do
  if [ -f "scripts/check-$name.sh" ]; then
    sh "scripts/check-$name.sh"
  else
    # check-privileges holds the change log's tables to CONTENT_TABLES, and check-search
    # search_fold to the cases the site and the apps share; the others ignore them. psql runs in
    # the database's container, so a file's text is handed in, not its path.
    local_psql -v content_tables="$CONTENT_TABLES" -v blanked_columns="$BLANKED_COLUMNS" \
      -v fold_cases="$(cat ../reader/src/search-fold.json)" < "scripts/sql/check-$name.sql"
  fi
  echo "check: $name holds"
done
