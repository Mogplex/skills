# Interactive Cockpit & Slash Commands

Slash commands execute **only inside the interactive TUI composer** (launched by bare `mogplex`). There is no `mogplex slash` shell subcommand. Use this reference to tell the user what to type.

## Run Control

| Intent | Command | Notes |
| --- | --- | --- |
| Start a local or remote run | `/run <task>` | Supports multi-agent role flags `--agent role:runtime:placement[:model]` or `@role:runtime:placement[:model]` (`role`: `architect\|builder\|reviewer\|tester\|researcher\|planner\|custom`; `runtime`: `mogplex\|claude_code\|codex\|custom`; `placement`: `local\|remote`) |
| Run an autonomous goal | `/goal <objective>` | Runs autonomously until verified complete |
| Plan work | `/plan [subject]` | Switches to read-only plan mode, optionally planning a subject |
| Steer an active run | `/steer <message>` | Injects mid-turn guidance into the currently running agent |
| Review recent changes | `/review [target]` | Reviews the current git diff or specified target for bugs, edge cases, security issues, and missing tests |
| Initialize repo guidance | `/init` | Scans the repository and creates `AGENTS.md` and starter commands |
| Compact conversation | `/compact [focus]` | Compacts conversation history, optionally focusing on a topic |
| Rewind workspace edits | `/rewind [id\|list]` (alias `/undo`) | Rewinds workspace edits to the last checkpoint or a specific checkpoint ID, or lists checkpoints |
| Fork session | `/fork` | Forks the current session into a new saved session |
| Manage multi-agent integration | `/integration [apply \| discard \| status]` | Applies, discards, or inspects pending multi-agent worktree integration |
| Cancel the active run | `/kill` | Same as `Esc`. Confirm before suggesting on long runs. |
| Resume a prior session | `/history` (alias `/resume`) | Opens the Run History drawer; from shell use `mogplex --continue` or `mogplex --resume <id>` |
| Target a cloud repo or return local | `/remote` (alias `/repos`), `/local` | Switches execution target between a Mogplex Cloud repo and local `cwd` |

## Drawers, Skills, Diagnostics & Memory

| Intent | Command | Notes |
| --- | --- | --- |
| Focus agents panel | `/agents` (alias `/agent`) | Lists agents on the active run and their controls |
| Manage MCP servers | `/mcp [add\|sync\|reauth\|login\|disable <name>\|enable <name>\|resources [server]\|prompts [server]]` | Opens MCP drawer, runs a sub-action, or inspects server resources/prompts |
| List, toggle, reload, or sync skills | `/skills [list\|activate <slug>\|deactivate <slug>\|reload\|sync]` | Lists discovered skills, toggles session activation (`enable`/`on` and `disable`/`off` aliases work), reloads from disk, or syncs cloud skills into `$MOGPLEX_HOME/skills.remote.json` |
| Invoke a skill directly | `/<skill-slug> [args]` or `$<skill-slug>` | Direct slash invocation (for skills with `user-invocable !== false`; built-in commands keep precedence) or inline `$slug` mention anywhere in a prompt |
| Run local diagnostics | `/doctor` | Checks auth, model, sandbox, MCP, hooks, skills (discovered, disabled, parse errors), and runtime |
| Inspect patches / diffs | `/diff` | Opens Diff drawer |
| Inspect token usage & cost | `/cost` | Opens Cost drawer |
| Inspect context breakdown | `/context` | Opens Cost drawer directly on the context window usage breakdown |
| Copy last assistant reply | `/copy` | Copies the latest assistant response to the clipboard |
| Export session transcript | `/export [json\|jsonl\|markdown\|patch]` | Opens Export drawer, optionally pre-selecting a format |
| Browse or edit project memory | `/memory` (alias `/memories`), `/remember <text>`, `/forget <id\|name>`, `/recall <query>` | Reads/updates `~/.mogplex/projects/<repo-slug>/memory/` |

## Cockpit, Permissions & Auth

| Intent | Command | Notes |
| --- | --- | --- |
| Switch model | `/model` | Opens Model Picker drawer (`[thinking]` tags thinking-capable models; press `e` to cycle effort) |
| Adjust thinking effort | `/effort [level]` (alias `/thinking`) | *(CLI v0.5.6+)* Show or set thinking effort (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, or value aliases `off` → `none`, `instant` → `minimal`, `max` → `xhigh`, `default` → `medium`). Persists `model_reasoning_effort` to user-level `~/.mogplex/config.toml` (a project `./.mogplex/config.toml` value overrides it on later launches). |
| Open permissions picker | `/permissions` | Interactive mode selection |
| Set permission mode | `/permissions <mode> [global]` | Modes: `yolo` (default, `bypass-permissions`), `regular` (`default`), `plan` (`plan-only`, session-only — `plan global` rejected), `accept-edits`. Press `Shift+Tab` in composer to cycle Regular, Yolo, Plan. |
| Switch color theme | `/theme [dark\|light\|auto]` | Switches or shows the cockpit color theme |
| Open in-app login screen | `/login` | `[Enter]` browser OAuth, `[k]` paste API key, `[q]` quit |
| Clear stored credentials | `/logout` | Clears `providers.mogplex` in `~/.mogplex/auth.json` (and local synced hosted state). Confirm before suggesting. |
| Show shortcuts / help | `/help` | Command palette is `Ctrl+K` |
| Clear transcript view | `/clear` | Clears transcript and resets conversation history |
| Quit cockpit | `/quit` (alias `/exit`) | Or double-tap `Ctrl+C` within 1500 ms |

*Custom markdown slash commands* in `.agents/commands/*.md`, `.mogplex/commands/*.md`, `$AGENTS_HOME/commands/*.md`, and `$MOGPLEX_HOME/commands/*.md` are dynamically loaded into `/` autocomplete with `[project]` / `[user]` tags. User-invocable skills also appear in `/` autocomplete alongside built-in and custom commands.

## User-Intent Quick Routing

| User asks… | Recommend |
| --- | --- |
| "Run a task on this repo" | Launch `mogplex` and type `/run <task>` (or run `mogplex -p "<task>"` / `mogplex exec "<task>"` headlessly) |
| "Use a skill in the CLI" | Type `/<skill-slug> <task>` or include `$<skill-slug>` in the prompt, run `/skills` to see/activate discovered skills, or pass `--skill <slug>` on launch |
| "Sync my cloud skills into the CLI" | Run `mogplex skills sync` from the shell or `/skills sync` in the composer |
| "Continue what I was working on here" | `mogplex --continue` from shell, or `/history` in the cockpit |
| "Follow a CI run" | `mogplex runs events <runId> --follow` |
| "Switch to Claude Sonnet / GPT" | `/model` in the composer, or launch with `mogplex -m <model-slug>` |
| "Turn thinking up / down / off" | `/effort high`, `/effort low`, or `/effort none` in the composer (or `mogplex --effort <level>`) |
| "Approve pending tool calls" | Use the Approval drawer (or `Ctrl+K` Command Palette if hidden) |
| "Run read-only / don't edit files" | `/permissions plan` |
| "Run supervised with approval prompts" | `/permissions regular` |
| "Run unattended" | `/permissions yolo` — explicitly flag that it skips local tool prompts (account connections set to "Asks first" still prompt) |
| "Why did `/pause` not work?" | `/pause` was removed in v0.4.2; use `/kill` (or `Esc`) to cancel |
