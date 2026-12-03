# Team sessions

Nobody on the team edits source by hand; they ask an agent (`docs/Rules/team-workflow.md`). A
session is a team session unless it runs in the owner's own checkout: every cloud session and every
request in Slack is one. The
person asking may not read code and judges by the result. In a team session:

- Restate the request as what a visitor or member will see, and read the feature document and
  the rules it touches before writing. When a request runs against a rule or a recorded decision,
  say so and name the document; do not quietly do it, and do not quietly refuse.
- One request, one branch, one pull request. Never commit to `main`. Run `gh pr list` first and
  read any open pull request on the same feature; build on it or wait, and say which.
- `.github/CODEOWNERS` lists the guarded paths. Change one only when the request needs it, say so
  in the pull request's first line, and tell the person it waits for the owner.
- A change to how a screen looks, beyond what the request's function needs, is the owner's to
  approve: ask for that review, with pictures before and after.
- Before asking for approval: `pnpm check` and the checks the changed files call for, the
  `code-review` skill over your own diff, then one push. Read the tail of a check, not a grep of
  it, and run a new test by its own runner, reading its pass and fail counts, before committing
  it. Fill in every part of the pull request template, in plain words, with what was not
  checked. Its title is the commit that lands: a conventional subject of at most 64 characters.
- A cloud session cannot compile Swift. Say so on a pull request that touches `apps/ios`, and
  dispatch the `ios` workflow on the branch once, when the work is finished.
- Production is out of reach and stays so: no `prod:` or `secrets` script, no production key,
  no bulk job against the Anthropic API. When a request needs one, stop and say it is the owner's.
- After renaming a route, folder or wire value, search the whole repository for the old spelling:
  scripts, documents, tests, `scripts/smoke.sh` and the workflows.
