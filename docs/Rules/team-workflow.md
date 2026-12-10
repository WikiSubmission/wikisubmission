# How the product changes

Nobody edits source by hand. A person describes a change to an agent; the agent writes it on a
branch of its own and opens a pull request; checks and an approval land it on `main`. This holds
for the team and for anyone outside it: an outside contributor's pull request meets the same
checks and the same approval. The agent's conduct is in `AGENTS.md`; this document is the
mechanism around it.

## Where to ask

Every route is an agent on the asking person's own seat, reading `AGENTS.md`, running
`scripts/agent-setup.sh` in the cloud and ending in a pull request:

- a cloud session on this repository at `claude.ai/code`, on a Claude Team seat;
- a cloud task in ChatGPT, or `@ChatGPT` in the team's requests channel in Slack, on a ChatGPT
  Business seat.

Nobody shares a login, and no request draws on a pay-as-you-go balance: extra usage stays off, so
a seat at its limit stops, and the request goes to another route.

## A request, start to finish

1. **Ask.** On any route, say what should be different, and for whom, in your own words. In
   Slack the work stays in the thread, where the team can follow it; a request with a long back
   and forth suits a cloud session instead. Every route ends the same way.
2. **Agree.** The agent restates the request as the change a visitor or member will see, names
   the feature document and rules it read, and says at once when the request needs a guarded
   path, a decision on the look, or runs against a recorded decision.
3. **Build.** One request, one branch, one pull request. The agent runs `pnpm check` and the
   checks the changed files call for before it pushes, and pushes once.
4. **Show.** The pull request follows `.github/pull_request_template.md`: what changes in plain
   words, pictures of the screens touched, what was checked and what was not. The
   `pull-request` check fails until every section is written and the title is a commit subject
   of at most 64 characters, so the description reads the same whichever agent wrote it.
5. **Approve.** Someone other than the person who asked reads the description, looks at the
   pictures and approves. A pull request that touches a guarded path waits for the owner. When
   an app rather than a person authors the pull request, GitHub cannot tell who asked; the
   thread or session can, and the person who asked never approves their own.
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

Production is not reachable from a session at all. Its configuration, its secrets and the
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
- **Android.** No workflow builds the Android app yet. A pull request that touches
  `apps/android` says whether `pnpm android compile` and `pnpm android unit` ran and where, and
  one that changes a screen there shows it on an emulator.
- **Three platforms.** A change to what a screen shows or does says, for the site, the iOS app
  and the Android app, what changed, what was checked and why a difference is meant. The
  description's own section asks for it.
- **Schema.** A migration is applied to production before its pull request merges, since the
  site's build reads the database. Only the owner can do that, so only the owner merges one.

## Two requests at once

Each session has its own clone and branch, so sessions never share a working tree. Before it
starts, an agent lists the open pull requests (`gh pr list`) and reads any that touch the same
feature; it builds on that branch or waits, and says which. A pull request behind `main` is
rebased by its own session. A migration's version is the time it was written, and two open pull
requests never share one.

## When a provider is unavailable

The gates are GitHub's, not an agent's: the `check` and `pull-request` workflows, the code
owners, the ruleset and the pre-push hook hold for any author, and the rules are plain documents
in git. When one route is down, slow or at its limit, the request goes to another; any other
coding agent that reads `AGENTS.md` works too, and so does a person at a terminal, since
`pnpm bootstrap`, `pnpm dev` and `pnpm check` need no AI at all. Every route lands through the same pull request,
checks and approval. Nothing here waits on one provider.

## Decisions

A feature document's Decisions say what was decided and why, dated, newest first, and name no
one: the pull request records who asked and who approved.
