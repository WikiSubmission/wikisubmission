# How the product changes

Most changes are made in the owner's local checkout: small ones directly on `main`, larger ones
on a branch. Team sessions,
including every cloud session, and outside contributions go through a pull request. The agent's
instructions for both are in `AGENTS.md`.

## In the owner's checkout

The size of the change decides where it is made:

- **On `main`:** a fix, a correction to copy or documents, or a small change to something that
  exists.
- **Ask first:** a medium-sized change, such as one that reworks an existing feature or touches
  several screens, or any change whose size is unclear. Ask the owner whether it goes on `main`
  or a branch before the first edit.
- **On a new branch:** a major change, a new feature, or an experiment that may be discarded. The
  branch gets a worktree of its own under `.claude/worktrees`, since switching branches in the
  shared checkout would move every other session with it. It is merged into `main` when the owner
  says so, and the worktree is removed after.

`pnpm check` passes before a
commit on either. Open a pull request only when the owner asks, and push only when the owner says
so.

Several sessions often share this checkout, its local database and port 3000:

- Read `git status` before touching a file. A change you did not make is another session's:
  leave it, and never stash, restore or reformat it.
- Commit by explicit path, never `git add -A` or `git commit -a`, since the index is shared.
- Use the server and the local stack already running. Say so before `pnpm db reset`, which
  empties the database under every session.
- The hooks check the working tree, so another session's unfinished file can fail your commit.
  Wait or ask; never skip the hook.

The sections from here to the last cover team sessions and outside contributions, except where
they name the owner's checkout.

## Where to ask

Every team route is an agent on the asking person's own seat, reading `AGENTS.md`, running
`scripts/agent-setup.sh` in the cloud and ending in a pull request:

- a cloud session on this repository at `claude.ai/code`, on a Claude Team seat;
- a cloud task in ChatGPT, on a ChatGPT Business seat.

Nobody shares a login, and no request draws on a pay-as-you-go balance: extra usage stays off, so
a seat at its limit stops, and the request goes to another route.

## A request, start to finish

1. **Ask.** On any route, say what should be different, and for whom, in your own words. Every
   route ends the same way.
2. **Agree.** The agent restates the request as the change a visitor or member will see, names
   the feature document and rules it read, and says at once when the request needs a guarded
   path, a decision on the look, or runs against a recorded decision.
3. **Build.** One request, one branch, one pull request. The agent runs `pnpm check` and the
   checks the changed files call for before it pushes, and pushes once.
4. **Show.** The pull request follows `.github/pull_request_template.md`: what changes in plain
   words, pictures of the screens touched, what was checked and what was not. The
   `pull-request` check fails until every section is written and the title is a commit subject
   of at most 64 characters, so the description reads the same whichever agent wrote it.
5. **Approve.** A teammate's pull request needs one approval, from someone other than the
   person who asked. One that touches a guarded path needs the owner's. When an app rather than
   a person authors the pull request, GitHub cannot tell who asked; the thread or session can,
   and a teammate never approves their own request. The owner may land any pull request without
   a second person's approval. An agent never uses that bypass unless the owner asks.
6. **Land.** Squash and merge. A merge to `main` is what production deploys from.

To change something in an open pull request, say so in its thread or session, or as a comment
on it; the agent pushes again and approvals start over. A review comment left open blocks the
merge until it is resolved.

## Guarded paths

`.github/CODEOWNERS` is the list, and it alone: this section says why, never which. A path is
guarded when a mistake in it is not fixed by the next commit, or when it is the mechanism itself:

- the schema and the privileged services, since a database's data outlives a revert and a
  migration must reach it before the code that reads it;
- sign-in, roles and donations;
- CI, hooks and the repository's scripts;
- dependencies, since a package is code nobody here wrote;
- the agents' own rules (`AGENTS.md`, `CLAUDE.md`, `.claude`, `docs/Rules`) and the design values, since every
  later session inherits them.

An agent may still change a guarded path when the request needs it. The pull request then says
so in its first line, and only the owner's approval lands it. To propose a new rule, ask an agent
for it like any other change.

Production is not reachable from a team session at all. Its configuration, its secrets and the
commands that reach it live apart from this repository, and the commands that need them
(`scripts/ops.mjs`) do nothing without them. Content stays edited on the dashboard, by the people
whose role allows it.

## What an approval means

The approver is not asked to read code. They confirm that the description is what is wanted,
that the pictures show it, and that `check` and `pull-request` are green. The agent is answerable for the code: it
reviews its own diff before it asks for approval and lists what it found and fixed.

- **The look.** A change to how a screen looks, beyond what the request's function needs, asks
  for the owner's review even on an open path, with pictures before and after.
- **iOS.** A cloud session runs Linux and cannot compile Swift. A pull request that touches
  `apps/ios` says so, and lands only after a green run of the `ios` workflow on its branch.
- **Android.** The `check` workflow compiles the Android app and runs its unit tests whenever a
  change touches it or what it reads (its tokens, the link list, the wire contract). A pull
  request that changes a screen there shows it on an emulator.
- **Three platforms.** A change to what a screen shows or does says, for the site, the iOS app
  and the Android app, what changed, what was checked and why a difference is meant. The
  description's own section asks for it.
- **Schema.** A migration is applied to production before its pull request merges, since the
  site's build reads the database. Only the owner can do that, so only the owner merges one.

## Two team requests at once

Each team session has its own clone and branch. Before it starts, its agent lists the open pull
requests (`gh pr list`) and reads any that touch the same feature; it builds on that branch or
waits, and says which. A pull request that conflicts with `main` is brought up to date by its
own session. A migration's version is the time it was written, and no two migrations share one,
in the owner's checkout or in a pull request.

## When a provider is unavailable

The gates are GitHub's, not an agent's: the `check` and `pull-request` workflows, the code
owners, the ruleset and the pre-push hook hold for any author, and the rules are plain documents
in git. When one route is down, slow or at its limit, the request goes to another; any other
coding agent that reads `AGENTS.md` works too, and so does a person at a terminal, since
`pnpm bootstrap`, `pnpm dev` and `pnpm check` need no AI at all. Every team route lands through the same
pull request, checks and approval rules. Nothing here waits on one provider.

## Decisions

A feature document's Decisions say what was decided and why, dated, newest first, and name no
one: git history records who made the change, and a pull request, where there was one, who asked
and who approved.
