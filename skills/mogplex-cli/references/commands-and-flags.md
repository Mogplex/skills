# Mogplex CLI — Commands, Flags, JSON Schemas & Exit Codes

Complete reference for the `mogplex` binary (`v0.5.7+`). All flags accept `--flag value` or `--flag=value`. Short-flag grouping (e.g., `-cj`) is not supported.

## 1. Bare Launcher, `mogplex exec`, & Local Prompt Mode (`mogplex [flags]` / `mogplex exec [flags] "<task>"`)

| Flag / Word | Alias | Value | Behavior |
| --- | --- | --- | --- |
| *(no args)* | — | — | Start interactive TUI cockpit (requires TTY unless `MOGPLEX_TUI_INTERACTIVE=1`) |
| `mogplex exec` | — | `[flags] [--] [prompt...]` | Run one local prompt headlessly without the TUI. Accepts positional prompt words, `-p`, or piped stdin; when stdin is piped alongside a positional prompt, stdin is attached automatically. |
| `-h`, `--help` | `mogplex help` | `[cmd] [verb]` | Print top-level, `exec`, or subcommand help and exit `0` |
| `-V`, `--version` | `mogplex version` | — | Print `mogplex <version>` and exit `0` |
| `--update` | — | — | Self-update via installer (`https://install.mogplex.com`). Must be passed alone (combining with other flags exits `2`). |
| `--logout` | — | — | Clear stored `providers.mogplex` token in `$MOGPLEX_HOME/auth.json` before launching TUI or `-p` (does not unset `MOGPLEX_API_KEY`). |
| `-c`, `--continue` | — | — | Resume newest saved session started in current `cwd` (mutually exclusive with `--resume`). |
| `-r`, `--resume` | — | `<sessionId>` | Resume specific saved session ID (mutually exclusive with `--continue`). |
| `-m`, `--model` | — | `<modelId>` | Override model for this launch (validated offline against disk catalog when fresh). |
| `--effort` | `--thinking`, `--reasoning-effort` | `<level>` | *(CLI v0.5.6+)* Override thinking effort (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, or value aliases `off` → `none`, `instant` → `minimal`, `max` → `xhigh`, `default` → `medium`). Invalid values exit `2`. Inherits `config.toml` / account default (falls back to `medium`); silently ignored on models without thinking controls. |
| `--skill` | — | `<slug>` *(repeatable / csv)* | Activate one or more discovered local or cloud-synced skills for this session or headless run. |
| `-p`, `--prompt` | — | `[task]` | Run one local prompt headlessly and exit. Reads piped stdin automatically when `<task>` is omitted (`echo "..." \| mogplex -p`). Use `--prompt=--text` if the prompt starts with a flag name. |
| `-g`, `--goal` | `mogplex /goal` | `[objective]` | Run an autonomous goal headlessly with self-verification until done (use `--goal=<objective>` with other flags, or `mogplex exec --goal "<objective>"`; pair with `--max-budget-usd` or `--max-turns`). |
| `--stdin` | — | *(bool)* | Requires `-p` / `exec` (else exit `2`). Appends piped stdin to an inline prompt (automatically enabled when `-p` omits `<task>` on piped stdin or when `exec` receives piped stdin). |
| `--output-format` | — | `text` \| `json` \| `stream-json` | Requires `-p` / `exec`. Plain text (default), single JSON summary object, or live NDJSON event stream. |
| `--json` | — | *(bool)* | Requires `-p` / `exec`. Shorthand for `--output-format json`. Emits a single JSON result object to stdout and suppresses progress lines on stderr. Cannot combine with a non-`json` `--output-format`. |
| `--permission-mode` | — | `regular` \| `yolo` \| `plan` \| `accept-edits` | In-memory permission mode for this launch (TUI or headless) without editing `permissions.json`. Also accepts `default`, `bypass`, `bypass-permissions`, `plan-only`. |
| `--yolo` | `--dangerously-skip-permissions` | *(bool)* | Shorthand for `--permission-mode yolo`. |
| `--allowed-tools` | — | `<csv>` | Extra comma-separated in-memory allow rules (repeatable). |
| `--disallowed-tools` | — | `<csv>` | Comma-separated in-memory deny rules (repeatable). |
| `-C`, `--cwd` | — | `<dir>` | Working directory for this invocation (TUI or headless). |
| `--worktree` | — | `[=<name>]` | Requires `-p` / `exec`. Run in a temporary git worktree off `HEAD`. In `mogplex exec`, pass `--worktree=<name>` for an explicit name so positional prompt words are not consumed. |
| `--max-turns` | — | `<n>` | Requires `-p` / `exec`. Cancel run if model turns exceed positive integer `n`. |
| `--max-budget-usd` | — | `<amount>` | Requires `-p` / `exec`. Cancel run if USD cost exceeds positive number `amount`. |
| `--system-prompt` | — | `<text>` | Requires `-p` / `exec`. System instructions for this run. |
| `--append-system-prompt` | — | `<text>` | Requires `-p` / `exec`. Additional system instructions appended for this run. |
| `--no-session-persistence` | — | *(bool)* | Keep session archive in memory only (do not write to disk). |

### `mogplex -p --json` Output Schema

```json
{
  "status": "completed",
  "text": "Assistant replies joined by \\n\\n",
  "sessionId": "20261208T031632Z-f54d16",
  "toolCalls": 2,
  "durationMs": 8412,
  "inputTokens": 2624,
  "outputTokens": 118,
  "error": "present only when status !== \"completed\""
}
```

- `status`: `"completed"`, `"failed"`, or `"cancelled"`.
- Parse errors exit `2` with stderr only (no JSON on stdout).
- Every post-parse error (missing auth, unknown `--model`, resume failure, runtime failure, first interrupt signal) writes `error: <reason>` to stderr AND one JSON object to stdout.

---

## 2. Cloud Subcommands

All cloud subcommands call `https://mogplex.com/api/v1/mogplex/*`, support `-h` / `--help` and `--json`, and accept `--` before positional arguments starting with `-`.

### `mogplex repos list` (`read`)
Lists cloud-linked repositories.

| Flag | Value | Notes |
| --- | --- | --- |
| `-q`, `--query` | `<text>` | Filter by repository name |
| `--limit` | `<N>` | Positive integer |
| `--json` | *(bool)* | NDJSON — one repo object per line (`id`, `full_name`, `installation_id`, `default_branch`, `root_directory`, `hidden`) |

Repos with `installation_id: null` cannot start cloud runs or automations until linked via the GitHub App at `https://mogplex.com/settings`.

### `mogplex run` (`write`, Full access)
Starts a cloud agent run.

```bash
mogplex run --repo <id> [options] [--] <prompt...>
```

| Flag | Aliases | Value | Required | Notes |
| --- | --- | --- | --- | --- |
| `--repo` | `--repo-id` | `<id>` | Yes | Repository UUID from `mogplex repos list` |
| `--harness` | — | `codex` \| `claude-code` | No | Cloud CLI agent harness (`-h` is always `--help`, not `--harness`) |
| `--effort` | `--thinking`, `--reasoning-effort` | `<level>` | No | *(CLI v0.5.6+)* Thinking effort (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, or aliases `off` → `none`, `instant` → `minimal`, `max` → `xhigh`, `default` → `medium`). Invalid values exit `2`; omitted inherits agent → account default → `medium`; ignored on models without thinking controls. |
| `--skill` | — | `<slug>` *(repeatable)* | No | Prepends `$<slug>` mention(s) to the prompt so the cloud run invokes the skill(s) automatically (deduplicated if already in prompt). |
| `--base-branch` | `--base` | `<branch>` | No | Base branch to branch from |
| `--branch` | `--working-branch` | `<branch>` | No | Target working branch |
| `--create-branch` | — | *(bool)* | No | Create the working branch |
| `--root` | `--root-directory` | `<dir>` | No | Subdirectory within the repository |
| `--conversation` | — | `<id>` | No | Attach to an existing conversation |
| `--workspace-session` | — | `<id>` | No | Attach to an existing workspace session |
| `--mode` | — | `SAFE` \| `AUTO` \| `YOLO` | No | Approval mode for Codex / Claude Code runs |
| `--idempotency-key` | — | `<key>` | No | Auto-generated UUID if omitted; reuse to safely retry |
| `--json` | — | *(bool)* | No | Single JSON object (`runId`, `status`, `replayed`, etc.) |
| `<prompt...>` | — | positional | Yes | Positional words joined with spaces |

### `mogplex runs get <id>` (`read`)
Fetches a single run snapshot.

- Flags: `--json` (single JSON detail object containing `runId`, `status`, `harness`, `repoId`, `branch`, `sandboxId`, `error`, `createdAt`, `updatedAt`, etc.).
- Terminal statuses: `success`, `failed`, `cancelled`. Active statuses: `pending`, `streaming`, `awaiting_input`.

### `mogplex runs events <id>` (`read`)
Lists or follows a run's sanitized event stream.

| Flag | Alias | Value | Notes |
| --- | --- | --- | --- |
| `-f`, `--follow` | — | *(bool)* | Stream live over SSE until terminal status (`success`, `failed`, `cancelled`). Exits `0` on `success`, `1` on `failed` / `cancelled`. |
| `--limit` | — | `<N>` | Positive integer |
| `--timeout` | — | `<seconds>` | Positive integer; default `1800` (30 min). Applies to `--follow`. On timeout, exits `1` while run continues server-side. |
| `--json` | — | *(bool)* | NDJSON: one event object per line; with `--follow`, final line is `{"runId":"...","status":"<terminal>"}` |

**Exit behavior:** `runs events --follow` streams over SSE (`GET /runs/{runId}/events/stream`) and exits `0` only on `success`. Terminal `failed` or `cancelled` runs exit `1`.

### `mogplex runs cancel <id>` (`write`)
Requests cancellation of a run (idempotent).

- Flags: `--json` (single JSON object).

### `mogplex sandboxes list` (`read`)
Lists cloud sandboxes.

| Flag | Aliases | Value | Notes |
| --- | --- | --- | --- |
| `--repo` | `--repo-id` | `<id>` | Filter by repository ID |
| `--status` | — | `<status>` | Filter by sandbox status |
| `--limit` | — | `<N>` | Positive integer |
| `--json` | — | *(bool)* | NDJSON — one sandbox object per line |

### `mogplex sandboxes stop <id>`
**Currently deferred (not implemented):** Validates auth, prints a message pointing to `https://mogplex.com/sandboxes/<id>` on stderr, and exits `1`.

### `mogplex skills` (`list` | `get` | `create` | `update` | `delete` | `sync`)
Manages local & Mogplex Cloud skills and syncs the cloud skill catalog into `$MOGPLEX_HOME/skills.remote.json` (`0600`, written atomically; also synced non-blockingly on CLI startup when authenticated).

| Subcommand | Scope | Usage & Flags |
| --- | --- | --- |
| `mogplex skills list` | `read` | `mogplex skills list [--repo <id>] [--q <query>] [--limit N] [--local] [--cloud] [--json]` — list local and/or cloud skills |
| `mogplex skills get` | `read` | `mogplex skills get <slug> [--repo <id>] [--json]` — inspect one skill's metadata, full `instructions`, and bundled `files` |
| `mogplex skills create` | `write` (Full access) | `mogplex skills create --name <name> [--description <desc>] [--instructions <text> \| --file <path>] [--license <str>] [--compatibility <str>] [--allowed-tools <csv>] [--tag <tag>] [--team <teamId>] [--no-agents] [--no-mcp] [--repo <id>] [--json]` — `--file` accepts either a `SKILL.md` file or a skill directory and auto-bundles sibling text files under `references/`, `scripts/`, `assets/`, etc. |
| `mogplex skills update` | `write` (Full access) | `mogplex skills update <slug-or-id> [--name ...] [--description ...] [--instructions ... \| --file ...] [--license ...] [--compatibility ...] [--allowed-tools ...] [--tag ...] [--team ...] [--expose-agents \| --no-agents] [--expose-mcp \| --no-mcp] [--repo <id>] [--json]` — update an owned cloud skill by UUID or catalog slug |
| `mogplex skills delete` | `write` (Full access) | `mogplex skills delete <slug-or-id> [--repo <id>] [--json]` — permanently delete an owned cloud skill by UUID or catalog slug (confirm with the user first) |
| `mogplex skills sync` | `read` | `mogplex skills sync [--repo <id>] [--json]` — pull Mogplex Cloud skills into `$MOGPLEX_HOME/skills.remote.json` for local discovery and offline progressive disclosure |

### `mogplex wire templates` (`read`)
Lists the 4 built-in Flow automation templates (`--json` emits NDJSON):
- `review-prs` (`pr_opened`)
- `triage-issues` (`issue_opened`)
- `fix-ci` (`ci_failure`)
- `answer-mentions` (`mention`)

### `mogplex wire create` (`write`, Full access)
Creates a Flow automation scoped to a single repository.

| Flag | Alias | Value | Required | Notes |
| --- | --- | --- | --- | --- |
| `-t`, `--template` | — | `<templateId>` | Yes | One of the template IDs from `wire templates` |
| `-r`, `--repo` | — | `<id\|owner/name>` | Yes | Target repository |
| `--name` | — | `<name>` | No | Defaults to template name |
| `--agent` | — | `<id\|name>` | No* | Matches agent UUID, name, slug, or `preset:<NAME>`. Without it, nodes are created unbound as a draft. |
| `--publish` | — | *(bool)* | No | Publish immediately. **Requires `--agent` or exits `2`.** |
| `--json` | — | *(bool)* | No | Single automation JSON object |

### `mogplex wire list` (`read`)
Lists existing Flow automations.

| Flag | Value | Notes |
| --- | --- | --- |
| `--limit` | `<N>` | Positive integer |
| `--cursor` | `<cursor>` | Opaque pagination cursor from previous output |
| `--json` | *(bool)* | NDJSON — one automation per line; if more pages exist, final line is `{"nextCursor":"..."}` |

---

## 3. Exit Codes Summary

| Code | Surface | Meaning |
| --- | --- | --- |
| `0` | All | Success (for `runs events --follow`, only when the run reaches `success`) |
| `1` | All | Runtime error, failed/cancelled `-p`/`exec` or `runs events --follow` run, missing auth in `-p`/`exec`, `--follow` timeout, or deferred `sandboxes stop` |
| `2` | All | Usage/argument parse error, unknown subcommand/flag, unknown `--model`, invalid `--effort` level, `--publish` without `--agent` |
| `64` | Cloud | Unauthorized (missing credential or HTTP 401) |
| `65` | Cloud | Forbidden (HTTP 403 — missing PAT scope or Automations-only restriction) |
| `69` | Cloud | Service unavailable (HTTP 503) |
| `75` | Cloud | Rate limited (HTTP 429 — safe to retry with backoff) |
| `128+N` | `-p`/`exec` | Terminated by signal (`129` SIGHUP, `130` SIGINT, `143` SIGTERM) |
