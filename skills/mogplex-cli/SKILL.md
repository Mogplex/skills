---
name: mogplex-cli
description: Operate the Mogplex CLI headlessly (local prompt mode `mogplex -p`, `mogplex exec`, `--skill`, and cloud subcommands `repos`, `run`, `runs`, `sandboxes`, `skills`, `wire`), manage local and cloud-synced skills, and guide users through the interactive Mogplex cockpit, slash commands, authentication, permissions, and repo config (`AGENTS.md`, `agent.json`, `~/.mogplex/`). Use whenever the user asks to run, automate, script, configure, authenticate, use skills in, or troubleshoot the `mogplex` CLI.
license: MIT
metadata:
  author: Mogplex
  version: "2.0.0"
---

# Mogplex CLI

The `mogplex` CLI is a single native binary with **two distinct operating surfaces**:

1. **Headless automation (you CAN run directly):**
   - Local one-shot prompt mode: `mogplex -p "<task>"` or `mogplex exec [flags] [--] "<task>"` (supports `-C/--cwd`, `--skill <slug>`, `--stdin`, `--output-format text|json|stream-json`, `--json`, `--resume <id> | --continue`, `-m <model>`, `--effort <level>`, `--permission-mode`, `--yolo`, `--worktree`, `--max-turns`, `--max-budget-usd`)
   - Cloud & skills subcommands: `mogplex repos`, `mogplex run`, `mogplex runs`, `mogplex sandboxes`, `mogplex skills`, `mogplex wire`
2. **Interactive TUI cockpit (you CANNOT drive):**
   - Bare `mogplex` opens an OpenTUI cockpit driven by slash commands (`/run`, `/goal`, `/skills`, `/<skill-slug>`, `/model`, `/effort`, `/permissions`, `/mcp`, `/doctor`, `/login`, etc.) and drawers. Never attempt to drive the TUI from a script or subshell; instead advise the user on which command to type.

## Preflight

Verify the binary before running commands or recommending CLI workflows:

```bash
command -v mogplex >/dev/null 2>&1 || { echo "mogplex CLI not installed" >&2; exit 1; }
mogplex --version
```

If missing, direct the user to install it (macOS/Linux: `curl -fsSL https://mogplex.com/install.sh | sh`; Windows x64 PowerShell: `iwr -useb https://mogplex.com/install.ps1 | iex`; docs: `https://docs.mogplex.com/cli/installation`). Update an existing install with `mogplex --update` (must be passed alone).

## Authentication Rules & Gotchas

- **There is no `mogplex login` or `mogplex login status` subcommand.**
- For headless / CI / agent runs, set `MOGPLEX_API_KEY="mog_..."` (created in **Settings → Mogplex Keys** at `https://mogplex.com/settings/mogplex-keys`). Starting cloud runs or mutating cloud skills requires a **Full access** key with `write` scope; an **Automations only** key fails with exit `65` (`403 AUTOMATION_REQUIRED`).
- For interactive use, tell the user to run `mogplex` (or type `/login` in the cockpit) to complete browser OAuth or paste an API key.
- **Auth gate gotcha:** Both bare `mogplex` and `mogplex -p` / `mogplex exec` require Mogplex auth (`MOGPLEX_API_KEY` or `~/.mogplex/auth.json`). Setting only `ANTHROPIC_API_KEY` or `OPENAI_API_KEY` will fail with exit `1`. However, once signed in to Mogplex, direct provider env vars take precedence over Mogplex gateway routing and can silently route calls away from the user's Mogplex account.
- **Hard rules:** Never read or edit `~/.mogplex/auth.json`, never echo raw keys, and never write keys into shell rc files on the user's behalf.

## Workflow 1: Local One-Shot Prompt Mode (`mogplex -p` / `mogplex exec`)

Use `mogplex -p` or `mogplex exec` to run the local in-process agent engine without starting the TUI.

```bash
# Single structured JSON result on stdout (suppresses progress noise on stderr)
mogplex -p "Summarize the auth middleware in src/" --json

# Positional prompt via mogplex exec with explicit working directory and skill
mogplex exec -C ./packages/api --skill deploy-checklist --json -- "Verify migration safety"

# Pipe input — pass --stdin with inline -p, or pipe directly into `mogplex exec`
git diff --staged | mogplex -p "Review this diff for regressions" --stdin --json
git diff --staged | mogplex exec --json -- "Review this diff for regressions"

# Chain follow-up turns using the returned sessionId
SESSION_ID=$(mogplex -p "Plan the refactor" --json | jq -r '.sessionId')
mogplex -p "Implement step 1" --resume "$SESSION_ID" --json
```

Critical behaviors in `-p` / `exec` mode:
- **Check exit code before parsing JSON:** Runtime/auth/model errors emit a single JSON object on stdout (with `"error"`), **but CLI usage/parse errors exit `2` with stderr only and empty stdout.**
- **No short-flag grouping or nonexistent flags:** Do not invent `--jsonl`, `--quiet`, `--yes`, `--auto-approve`, `--profile`, or `--sandbox`. (`-C` / `--cwd` and `--skill` ARE supported.) Use `--prompt=--flag-like` (or `--` in `mogplex exec`) when the prompt begins with `-`.
- **Approvals are auto-declined:** Any tool call requiring interactive approval is automatically declined without blocking. Pass `--permission-mode accept-edits` or `--yolo` (or confirm the user's permission mode) if edits/commands are needed.
- **User questions cancel the run:** Write self-contained prompts; if the agent asks a clarifying question (`request_user_input`), headless runs cancel and exit `1`.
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
  --skill deploy-checklist \
  --create-branch \
  --idempotency-key "task-$(date +%s)" \
  --json \
  -- "Fix the failing unit tests in packages/auth" | jq -r '.runId')

# 3. Tail events until terminal status (default timeout: 1800s; exits 0 on success, 1 on failed/cancelled)
mogplex runs events "$RUN_ID" --follow --timeout 900 --json

# 4. Inspect final run details if needed
mogplex runs get "$RUN_ID" --json
```

Critical cloud subcommand gotchas:
- **`mogplex runs events <id> --follow` exits `0` ONLY on `success`, and exits `1` on `failed`, `cancelled`, or `--timeout`.** The final NDJSON line under `--json` is `{"runId":"...","status":"<terminal>"}`.
- **`-h` is ALWAYS `--help`**, never `--harness`.
- **`mogplex sandboxes stop <id>` is not yet implemented** (always exits `1` and points to the web app).
- **Automations via `mogplex wire`:** List templates with `mogplex wire templates --json`; create with `mogplex wire create -t <template> -r <id|owner/name> [--agent <id|name>] [--publish] --json`. Note that `--publish` fails with exit `2` unless `--agent` is also supplied.

## Workflow 3: Local & Cloud-Synced Skills Inside Mogplex CLI

The CLI implements the `agentskills.io` spec plus the Mogplex Agent Skills data model with **progressive disclosure**:
- **Discovery paths (highest → lowest precedence):**
  1. Repo (deeper subdir closer to `cwd` wins over project root): `.mogplex/skills`, `.agents/skills`, `.claude/skills`, `.codex/skills`
  2. User: `$MOGPLEX_HOME/skills`, `~/.agents/skills`, `~/.claude/skills`
  3. Cloud cache: `$MOGPLEX_HOME/skills.remote.json` (synced from Mogplex Cloud via `mogplex skills sync` or `/skills sync`)
  4. System: `$MOGPLEX_HOME/skills/.system`
  5. Admin (Unix): `/etc/mogplex/skills`
- **Progressive disclosure:** Only a compact `## Available skills` index (up to 60 entries) goes into the cached system prompt. The model calls `find_skills` and `load_skill({ slug, file? })` (up to 32,000 chars) on demand.
- **Explicit invocation:**
  - CLI flags: `--skill <slug>` (repeatable; works on bare `mogplex`, `mogplex -p`, `mogplex exec`, and `mogplex run`)
  - Composer & prompts: `/<skill-slug> [args]`, `$skill-slug` anywhere in the prompt, or `/skills [list | activate <slug> | deactivate <slug> | reload | sync]`
- **Cloud skills management subcommand:** `mogplex skills list|get|create|update|delete|sync` (see [Commands & Flags](references/commands-and-flags.md)).

## Exit Code Handling

| Code | Meaning | Action |
| --- | --- | --- |
| `0` | Success (`runs events --follow` returns `0` only on `success`) | Proceed |
| `1` | Runtime failure, failed/cancelled `-p`/`exec` or `runs events --follow` run, not signed in (`-p`/`exec`), follow timeout, or deferred command | Inspect stderr / `.error` / `.status`; cancel timed-out runs with `mogplex runs cancel <id>` |
| `2` | Usage/parse error, invalid flag combination, unknown `--model`, or invalid `--effort` | Fix arguments; do not parse stdout as JSON |
| `64` | Unauthorized (missing credential or HTTP 401) | Check `MOGPLEX_API_KEY` or ask user to run `/login` |
| `65` | Forbidden (HTTP 403 — missing scope or Automations-only key) | Use a Full access PAT with `write` scope |
| `69` | Service unavailable (HTTP 503) | Retry with backoff |
| `75` | Rate limited (HTTP 429) | Retry with exponential backoff (respect idempotency key) |
| `128+N` | Terminated by signal (`130` SIGINT, `143` SIGTERM) | Handle interruption cleanly |

## Repo-Local Config & Interactive Cockpit Guidance

- You **can** help author `<repo>/AGENTS.md` (durable repo guidance), `<repo>/agent.json` (`model`, `system_prompt_suffix`, `disabled_tools`, `extra_slash_dirs`, `personality`), and checked-in skills under `.agents/skills/<slug>/SKILL.md` or `.claude/skills/<slug>/SKILL.md`.
- Confirm with the user before editing anything under `~/.mogplex/`.
- **Permissions pitfall (`allow > ask > deny`):** The most permissive matching rule across mode defaults, global `~/.mogplex/permissions.json`, and project `~/.mogplex/projects/<repo-slug>/permissions.json` wins. A project `deny` rule cannot tighten a global or mode-default `allow`.
- When the user wants an interactive cockpit action (switching models, adjusting thinking effort, toggling skills, approving tool calls, inspecting diffs/cost/memory, or logging in), give them the exact slash command to type in the composer (`/model`, `/effort [level]`, `/skills`, `/permissions regular|yolo|plan|accept-edits`, `/mcp`, `/doctor`, `/diff`, `/cost`, `/history`, `/export`, `/login`, `/logout`, `/kill`, `/quit`).

## Detailed References

Load these files only when you need complete flag tables, slash command mappings, or config schemas:
- [Commands, Flags, JSON Schemas & Exit Codes](references/commands-and-flags.md)
- [Interactive Cockpit & Slash Commands](references/cockpit-and-slash-commands.md)
- [Authentication, Environment Variables & Configuration](references/auth-and-config.md)
