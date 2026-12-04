@AGENTS.md

# Claude Code

The rules above are every agent's. What follows is Claude Code's own.

- `.claude/settings.json` holds the permissions and the session hook, `.claude/session-start.sh`,
  which installs the workspace in a cloud session. The cloud environment's setup script is
  `scripts/agent-setup.sh`, pasted into the environment's settings.
- Before asking for approval, run the `code-review` skill over your own diff.
