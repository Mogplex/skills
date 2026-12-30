# Mogplex CLI — Authentication, Environment Variables & Configuration

## 1. Authentication Resolution Order

1. **`MOGPLEX_API_KEY` environment variable** (highest priority for Mogplex auth — overrides stored credentials for TUI, `-p`, `exec`, and all cloud subcommands).
2. **Stored Mogplex credential** in `$MOGPLEX_HOME/auth.json` (`~/.mogplex/auth.json`, mode `0600`) under `providers.mogplex` (`oauth` with automatic refresh, or `api_key`).
3. **No Mogplex credential** → interactive `mogplex` opens the login screen; `mogplex -p` / `exec` exits `1`; cloud subcommands exit `64`.

### Direct Provider Escape Hatches
Supported env vars: `VERCEL_API_TOKEN`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `DEEPSEEK_API_KEY`, `XAI_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `COHERE_API_KEY`, `OLLAMA_HOST`.

**Important:**
- Setting *only* a direct provider env var does **not** bypass the Mogplex sign-in gate in `mogplex`, `mogplex -p`, or `mogplex exec`.
- Once signed in to Mogplex, any set direct provider env var **outranks** the Mogplex gateway during provider resolution. If the cockpit routes to an unexpected provider, check for stray provider env vars (redacting values):

```bash
env | grep -E '^(MOGPLEX|ANTHROPIC|OPENAI|GOOGLE_GENERATIVE_AI|GROQ|MISTRAL|DEEPSEEK|XAI|COHERE|VERCEL|OLLAMA)_' | sed 's/=.*/=<redacted>/'
```

### Troubleshooting Auth

| Symptom | Fix |
| --- | --- |
| Login screen appears on every launch | No `MOGPLEX_API_KEY` and nothing stored in `~/.mogplex/auth.json`. Sign in via browser OAuth (`[Enter]`) or paste a PAT (`[k]`). |
| Cloud command exits `64` | Missing or expired/revoked `MOGPLEX_API_KEY` or OAuth token. Set a valid PAT or re-authenticate via `/login`. |
| `mogplex run`, `skills create/update/delete`, or `wire create` exits `65` | PAT lacks `write` scope or is restricted to **Automations only**. Issue a **Full access** key with `read` + `write` at `https://mogplex.com/settings/mogplex-keys`. |
| Signed in, but prompts report no model access | Check enabled models and plan access at `https://docs.mogplex.com/web/models` and `https://mogplex.com/settings`. |
| Unexpected model/provider after `/login` | A direct provider env var (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, etc.) is overriding Mogplex gateway routing. Unset it and relaunch. |
| Switch accounts | Run `/logout` in the composer (or `mogplex --logout`), confirm `MOGPLEX_API_KEY` is unset, then `/login`. |

---

## 2. Environment Variables

| Variable | Purpose |
| --- | --- |
| `MOGPLEX_API_KEY` | Bearer PAT (`mog_...`) for headless runs, `-p`, `exec`, and cloud subcommands |
| `MOGPLEX_HOME` | Override state directory (default `~/.mogplex`); ideal for isolating CI or test runs |
| `MOGPLEX_PROFILE` | Activate `[profiles.<name>]` from `config.toml` |
| `MOGPLEX_URL` | Override cloud API origin (default `https://mogplex.com`). Must be `https://*.mogplex.com` (`www.` auto-rewritten to apex), or loopback HTTP only when `MOGPLEX_DEV=1` and `NODE_ENV !== "production"` |
| `MOGPLEX_MCP_TOOL_LOADING` | `deferred` (load MCP tool schemas on demand) or `eager` (send all schemas every turn); unset = automatic |
| `MOGPLEX_REMOTE_SKILLS_TIMEOUT_MS` | Timeout in milliseconds for Mogplex Cloud skills sync (default `5000`) |
| `MOGPLEX_DEBUG=1` | Write verbose stream/tool events to `~/.mogplex/logs/<session-id>.jsonl` |
| `MOGPLEX_TUI_DIAG=1` | Keep stderr live and show AI SDK warnings in `-p` / `exec` |
| `MOGPLEX_REDUCED_MOTION` | Reduce TUI animations |
| `MOGPLEX_INSTALL_DIR`, `MOGPLEX_VERSION` | Installer script overrides |

---

## 3. On-Disk State, Skills Discovery & Configuration Precedence

All Mogplex-owned files use `0600` (directories `0700`). `<repo-slug>` derives from `git remote get-url origin` (falling back to slugified absolute `cwd`), so git worktrees of the same repo share one project directory while `--continue` still scopes to exact `cwd`.

| Path | Purpose |
| --- | --- |
| `<repo>/AGENTS.md`, `AGENTS.override.md`, `~/.mogplex/AGENTS.md` | Durable instructions walked from `.git` root down to `cwd` |
| `<repo>/agent.json` | Strict JSON: `{ model?, system_prompt_suffix?, disabled_tools?, extra_slash_dirs?, personality? }` |
| `~/.mogplex/config.toml`, `./.mogplex/config.toml` | Advanced TOML config (`model_reasoning_effort`, `[[skills.config]]`, `[profiles.*]`, `[mcp_servers.*]`, `[mcp_sync]`, `check_for_update_on_startup`, `[output_harness]`, `[orchestration]`) |
| `~/.mogplex/skills.remote.json` | Atomic (`0600`) synced Mogplex Cloud skills cache populated on startup when authenticated and via `mogplex skills sync` / `/skills sync` |
| `~/.mogplex/permissions.json` | Global permission mode + `allow`/`ask`/`deny` rules |
| `~/.mogplex/projects/<repo-slug>/permissions.json` | Per-project permission overrides |
| `~/.mogplex/projects/<repo-slug>/mcp.local.json` | Per-project local MCP servers (`stdio`/`http`) and `disabled` cloud server names |
| `~/.mogplex/projects/<repo-slug>/conversations/` | Saved sessions (max 200 per project; optimistic concurrency forks on collision) |
| `~/.mogplex/projects/<repo-slug>/memory/` | Per-project memory |
| `~/.mogplex/logs/<session-id>.jsonl` | Redacted session logs |

### CLI Skills Discovery & `[[skills.config]]`

Skills are discovered automatically across scopes in precedence order (highest → lowest):
1. **Repo** (deeper subdirectories closer to `cwd` override parent/root): `.mogplex/skills`, `.agents/skills`, `.claude/skills`, `.codex/skills`
2. **User**: `$MOGPLEX_HOME/skills`, `~/.agents/skills`, `~/.claude/skills`
3. **Cloud cache**: `$MOGPLEX_HOME/skills.remote.json` (synced from Mogplex Cloud)
4. **System**: `$MOGPLEX_HOME/skills/.system`
5. **Admin** (Unix): `/etc/mogplex/skills`

Disable or configure individual skills in `~/.mogplex/config.toml` or `./.mogplex/config.toml`:

```toml
[[skills.config]]
name = "legacy-deploy"
enabled = false
```

The CLI exposes only a compact `## Available skills` index (up to 60 entries) in the cached system prompt; the model calls `find_skills` and `load_skill({ slug, file? })` (32,000-char cap) on demand. Run `/doctor` in the cockpit to inspect discovered skills, disabled overrides, and frontmatter parse errors.

**Config precedence (lowest → highest):**
1. Built-in defaults (including `"medium"` thinking effort when supported)
2. Synced Mogplex account default (e.g., **Models → Configuration** default thinking effort)
3. `$MOGPLEX_HOME/config.toml` (user config; updated by `/effort` and `e` in `/model`)
4. `./.mogplex/config.toml` (project config; overrides user `config.toml` on launch)
5. Active `[profiles.<name>]` (`MOGPLEX_PROFILE` or `profile` key)
6. Environment overrides
7. CLI flags (`--model`, `--effort`, `--skill`, `-C`/`--cwd`) and runtime permission store

### Permissions Schema & Resolution Rule

- Built-in default mode: `bypass-permissions` (`yolo`).
- Rules use `Bash(<cmd>)` (exact) or `Bash(<cmd>:*)` (prefix) inside `allow`, `ask`, and `deny` arrays.
- **Most permissive rule wins (`allow > ask > deny`)** across mode defaults + global `permissions.json` + project `permissions.json`. A project `deny` rule cannot override a global or mode-default `allow`.
- Synced Mogplex Cloud connections honor account-level settings (**Runs**, **Asks first**, **Off**). **Asks first** prompts even in `yolo` mode; `plan` mode always blocks connection tools.

### Local MCP Server Config (`config.toml` & `mcp.local.json`)

- Server names must match `/^[A-Za-z0-9_.-]+$/`, max 64 chars, and cannot contain `__` (reserved for `mcp__<server>__<tool>`).
- In `config.toml` `[mcp_servers.<name>]`, literal `bearer_token` values are rejected — always use `bearer_token_env_var` or `env_http_headers`.
- Disable cloud MCP sync in `config.toml` with `[mcp_sync] enabled = false`.
