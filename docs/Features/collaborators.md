# Collaborators

Who worked on a thing, named by email, on anything in the site that has them.

## What it is

Whoever keeps a thing adds people by email, several at once. One whose address has an account is
shown as that person, with their picture; until then the keeper sees the address marked
"Pending registration", and the person appears by themselves once they sign up. A public page
names only those with an account and a display name, and never shows an address.

Studio's collections are the one kind today.

## Where it lives

- Database: `packages/db/supabase/migrations/20261224235900_collaborators_by_email.sql`.
- Web: `apps/web/lib/collaborators/` (the types, the reads and the actions),
  `apps/web/app/dashboard/_frame/collaborators.tsx` (the keeper's row) and
  `apps/web/components/people.tsx` (the public line).
- The iOS and Android apps show no collaborators; they have no Studio.

## How it works

A collaborator is a `kind`, the thing's id and either an address typed in or an account picked
from a list, as inviting someone to a Studio collection does. The database alone says who may
read and change a list, by its kind. An account is matched by its confirmed address when the page
is read, so nothing is copied from a profile. Someone who signs in with Apple's private relay has
that relay address, which their usual one does not match. A list holds at most 40.

### Adding another area

In one migration:

1. Add its kind to `keeps_collaborators` (who may change the list) and `shows_collaborators`
   (whether a guest may see the thing).
2. Put `forget_collaborators('<kind>')` on its table, after delete.
3. Cover both in that area's database check.

Then in the web app: add the kind to `CollaborationKind` and its pages to `actions.ts`, render
`CollaboratorsRow` with `collaboratorsOf` where it is edited, and `People` with `peopleOf` where
it is shown, or `PeopleNames` as a value in a table of facts. `CollaboratorsRow` sits inside a `Flow`, as setup rows do.

## What it stores

`collaborators`: `kind`, `subject` (the thing's id as text), `email` or `member`, `added_at`.
No browser role reads or writes it; it is reached through `collaborators_of`,
`public_collaborators`, `add_collaborators` and `remove_collaborator`. Deleting an account
removes its rows and its typed address.

## What it touches

`profiles` for the name and picture ([accounts](accounts.md)), and [Studio](studio.md).

## Decisions

- 2026-12-24: collaborators are added by email, and one shared table and set of functions serves
  every area, so the next one adds its kind and keeps no list of its own. Addresses are private,
  so they are not in a column a public page reads. One picked as an account is kept as that
  account, so whoever picked them is never shown an address. Added `CollaboratorsRow` for the
  keeper and `People` for the public page.
