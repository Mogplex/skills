---
name: mogplex-cli
description: Operate the Mogplex CLI headlessly (local prompt mode `mogplex -p` and cloud subcommands `repos`, `run`, `runs`, `sandboxes`, `wire`) and guide users through the interactive Mogplex cockpit, slash commands, authentication, permissions, and repo config (`AGENTS.md`, `agent.json`, `~/.mogplex/`). Use whenever the user asks to run, automate, script, configure, authenticate, or troubleshoot the `mogplex` CLI.
license: MIT
metadata:
  author: Mogplex
  version: "1.0.0"
---

# Mogplex CLI

The `mogplex` CLI is a single native binary with **two distinct operating surfaces**:

1. **Headless automation (you CAN run directly):**
   - Local one-shot prompt mode: `mogplex -p "<task>" [--stdin] [--json] [--resume <id> | --continue] [-m <model>] [--effort <level>]`
   - Cloud subcommands: `mogplex repos`, `mogplex run`, `mogplex runs`, `mogplex sandboxes`, `mogplex wire`
2. **Interactive TUI cockpit (you CANNOT drive):**
   - Bare `mogplex` opens an OpenTUI cockpit driven by slash commands (`/run`, `/model`, `/effort`, `/permissions`, `/mcp`, `/login`, etc.) and drawers. Never attempt to drive the TUI from a script or subshell; instead advise the user on which command to type.

## Preflight

Verify the binary before running commands or recommending CLI workflows:

```bash
command -v mogplex >/dev/null 2>&1 || { echo "mogplex CLI not installed" >&2; exit 1; }
mogplex --version
```

If missing, direct the user to install it (macOS/Linux: `curl -fsSL https://mogplex.com/install.sh | sh`; Windows x64 PowerShell: `iwr -useb https://mogplex.com/install.ps1 | iex`; docs: `https://docs.mogplex.com/cli/installation`). Update an existing install with `mogplex --update` (must be passed alone).

## Authentication Rules & Gotchas

- **There is no `mogplex login` or `mogplex login status` subcommand.**
- For headless / CI / agent runs, set `MOGPLEX_API_KEY="mog_..."` (created in **Settings → Mogplex Keys** at `https://mogplex.com/settings/mogplex-keys`). Starting cloud runs requires a **Full access** key with `write` scope; an **Automations only** key fails with exit `65` (`403 AUTOMATION_REQUIRED`).
- For interactive use, tell the user to run `mogplex` (or type `/login` in the cockpit) to complete browser OAuth or paste an API key.
- **Auth gate gotcha:** Both bare `mogplex` and `mogplex -p` require Mogplex auth (`MOGPLEX_API_KEY` or `~/.mogplex/auth.json`). Setting only `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` will fail with exit `1`. However, once signed in to Mogplex, direct provider env vars take precedence over Mogplex gateway routing and can silently route calls away from the user's Mogplex account.
- **Hard rules:** Never read or edit `~/.mogplex/auth.json`, never echo raw keys, and never write keys into shell rc files on the user's behalf.

## Workflow 1: Local One-Shot Prompt Mode (`mogplex -p`)

Use `mogplex -p` to run the local in-process agent engine in the current working directory without starting the TUI.

```bash
# Single structured JSON result on stdout (suppresses progress noise on stderr)
mogplex -p "Summarize the auth middleware in src/" --json

# Pipe input — MUST pass --stdin or piped input is silently ignored
git diff --staged | mogplex -p "Review this diff for regressions" --stdin --json

# Chain follow-up turns using the returned sessionId
SESSION_ID=$(mogplex -p "Plan the refactor" --json | jq -r '.sessionId')
mogplex -p "Implement step 1" --resume "$SESSION_ID" --json
```

Critical behaviors in `-p` mode:
- **Check exit code before parsing JSON:** Runtime/auth/model errors emit a single JSON object on stdout (with `"error"`), **but CLI usage/parse errors exit `2` with stderr only and empty stdout.**
- **No short-flag grouping or nonexistent flags:** Do not invent `--jsonl`, `--quiet`, `--yes`, `--auto-approve`, `--profile`, `--sandbox`, or `--cwd`. Use `--prompt=--flag-like` when the prompt begins with `-`.
- **Approvals are auto-declined:** Any tool call requiring interactive approval is automatically declined without blocking. If the user previously saved `regular` or `plan` permission mode, edits/shell commands will be declined (silently under `--json`).
- **User questions cancel the run:** Write self-contained prompts; if the agent asks a clarifying question (`request_user_input`), `-p` cancels the run and exits `1`.
- **Isolate automated runs when needed:** Set `MOGPLEX_HOME="$(mktemp -d)"` alongside `MOGPLEX_API_KEY` so scripts do not pollute `~/.mogplex/`.

## Workflow 2: Cloud Headless Runs (`mogplex repos` / `run` / `runs`)

```bash
# 1. Resolve repo ID and confirm a GitHub App installation is linked
REPO_ID=$(mogplex repos list --query "owner/repo" --json \
  | jq -r 'select(.installation_id != null) | .id' | head -n1)

# 2. Start a cloud run (pass -- before prompts that could start with -)
RUN_ID=$(mogplex run \
  --repo "$REPO_ID" \
  --harness codex \
  --create-branch \
  --idempotency-key "task-$(date +%s)" \
  --json \
  -- "Fix the failing unit tests in packages/auth" | jq -r '.runId')

# 3. Tail events until terminal status (default timeout: 1800s)
mogplex runs events "$RUN_ID" --follow --timeout 900 --json

# 4. REQUIRED: verify terminal status explicitly
STATUS=$(mogplex runs get "$RUN_ID" --json | jq -r '.status')
test "$STATUS" = "success"
```

Critical cloud subcommand gotchas:
- **`mogplex runs events <id> --follow` exits `0` even when the run ends in `failed` or `cancelled`!** Always inspect the final NDJSON status object (`{"runId":"...","status":"..."}`) or call `mogplex runs get <id> --json`.
- **`-h` is ALWAYS `--help`**, never `--harness`.
- **`mogplex sandboxes stop <id>` is not yet implemented** (always exits `1` and points to the web app).
- **Automations via `mogplex wire`:** List templates with `mogplex wire templates --json`; create with `mogplex wire create -t <template> -r <id|owner/name> [--agent <id|name>] [--publish] --json`. Note that `--publish` fails with exit `2` unless `--agent` is also supplied.

## Exit Code Handling

| Code | Meaning | Action |
| --- | --- | --- |
| `0` | Success (`runs events --follow` also returns `0` on `failed`/`cancelled`) | Inspect JSON `.status` for cloud runs |
| `1` | Runtime failure, cancelled run, not signed in (`-p`), follow timeout, or deferred command | Inspect stderr / `.error`; cancel timed-out runs with `mogplex runs cancel <id>` |
| `2` | Usage/parse error, invalid flag combination, or unknown `--model` | Fix arguments; do not parse stdout as JSON |
| `64` | Unauthorized (missing credential or HTTP 401) | Check `MOGPLEX_API_KEY` or ask user to run `/login` |
| `65` | Forbidden (HTTP 403 — missing scope or Automations-only key) | Use a Full access PAT with `write` scope |
| `69` | Service unavailable (HTTP 503) | Retry with backoff |
| `75` | Rate limited (HTTP 429) | Retry with exponential backoff (respect idempotency key) |
| `128+N` | Terminated by signal (`130` SIGINT, `143` SIGTERM) | Handle interruption cleanly |

## Repo-Local Config & Interactive Cockpit Guidance

- You **can** help author `<repo>/AGENTS.md` (durable repo guidance) and `<repo>/agent.json` (`model`, `system_prompt_suffix`, `disabled_tools`, `extra_slash_dirs`, `personality`).
- Confirm with the user before editing anything under `~/.mogplex/`.
- **Permissions pitfall (`allow > ask > deny`):** The most permissive matching rule across mode defaults, global `~/.mogplex/permissions.json`, and project `~/.mogplex/projects/<repo-slug>/permissions.json` wins. A project `deny` rule cannot tighten a global or mode-default `allow`.
- When the user wants an interactive cockpit action (switching models, adjusting thinking effort, approving tool calls, inspecting diffs/cost/memory, or logging in), give them the exact slash command to type in the composer (`/model`, `/effort [level]`, `/permissions regular|yolo|plan|accept-edits`, `/mcp`, `/diff`, `/cost`, `/history`, `/export`, `/login`, `/logout`, `/kill`, `/quit`).

## Detailed References

Load these files only when you need complete flag tables, slash command mappings, or config schemas:
- [Commands, Flags, JSON Schemas & Exit Codes](references/commands-and-flags.md)
- [Interactive Cockpit & Slash Commands](references/cockpit-and-slash-commands.md)
- [Authentication, Environment Variables & Configuration](references/auth-and-config.md)
