# Interactive Cockpit & Slash Commands

Slash commands execute **only inside the interactive TUI composer** (launched by bare `mogplex`). There is no `mogplex slash` shell subcommand. Use this reference to tell the user what to type.

## Run Control

| Intent | Command | Notes |
| --- | --- | --- |
| Start a local or remote run | `/run <task>` | Supports multi-agent role flags `--agent role:runtime:placement[:model]` or `@role:runtime:placement[:model]` (`role`: `architect\|builder\|reviewer\|tester\|researcher\|planner\|custom`; `runtime`: `mogplex\|claude_code\|codex\|custom`; `placement`: `local\|remote`) |
| Plan work | `/plan [subject]` | Starts planning / enters read-only planning workflow |
| Cancel the active run | `/kill` | Same as `Esc`. Confirm before suggesting on long runs. |
| Resume a prior session | `/history` (alias `/resume`) | Opens the Run History drawer; from shell use `mogplex --continue` or `mogplex --resume <id>` |
| Target a cloud repo or return local | `/remote` (alias `/repos`), `/local` | Switches execution target between a Mogplex Cloud repo and local `cwd` |

## Drawers & Inspection

| Intent | Command | Notes |
| --- | --- | --- |
| Focus agents panel | `/agents` (alias `/agent`) | Lists agents on the active run |
| Manage MCP servers | `/mcp [add\|sync\|reauth\|login\|disable <name>\|enable <name>]` | Opens MCP drawer or runs sub-action |
| Inspect patches / diffs | `/diff` | Opens Diff drawer |
| Inspect token usage & cost | `/cost` | Opens Cost drawer |
| Export session transcript | `/export` | Opens Export drawer (Markdown, JSON, JSONL) |
| Browse or edit project memory | `/memory` (alias `/memories`), `/remember <text>`, `/forget <id\|name>`, `/recall <query>` | Reads/updates `~/.mogplex/projects/<repo-slug>/memory/` |

## Cockpit, Permissions & Auth

| Intent | Command | Notes |
| --- | --- | --- |
| Switch model | `/model` | Opens Model Picker drawer (`[thinking]` tags thinking-capable models; press `e` to cycle effort) |
| Adjust thinking effort | `/effort [level]` (alias `/thinking`) | *(CLI v0.5.6+)* Show or set thinking effort (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, or value aliases `off` → `none`, `instant` → `minimal`, `max` → `xhigh`, `default` → `medium`). Persists `model_reasoning_effort` to user-level `~/.mogplex/config.toml` (a project `./.mogplex/config.toml` value overrides it on later launches). |
| Open permissions picker | `/permissions` | Interactive mode selection |
| Set permission mode | `/permissions <mode> [global]` | Modes: `regular` (`default`), `yolo` (`bypass-permissions`), `plan` (`plan-only`, session-only — `plan global` rejected), `accept-edits`. Press `Shift+Tab` in composer to cycle Regular, Yolo, Plan. |
| Open in-app login screen | `/login` | `[Enter]` browser OAuth, `[k]` paste API key, `[q]` quit |
| Clear stored credentials | `/logout` | Clears `providers.mogplex` in `~/.mogplex/auth.json` (and local synced hosted state). Confirm before suggesting. |
| Show shortcuts / help | `/help` | Command palette is `Ctrl+K` |
| Clear transcript view | `/clear` | Clears the cockpit transcript |
| Quit cockpit | `/quit` (alias `/exit`) | Or double-tap `Ctrl+C` within 1500 ms |

## User-Intent Quick Routing

| User asks… | Recommend |
| --- | --- |
| "Run a task on this repo" | Launch `mogplex` and type `/run <task>` (or run `mogplex -p "<task>"` headlessly) |
| "Continue what I was working on here" | `mogplex --continue` from shell, or `/history` in the cockpit |
| "Follow a CI run" | `mogplex runs events <runId> --follow` |
| "Switch to Claude Sonnet / GPT" | `/model` in the composer, or launch with `mogplex -m <model-slug>` |
| "Turn thinking up / down / off" | `/effort high`, `/effort low`, or `/effort none` in the composer (or `mogplex --effort <level>`) |
| "Approve pending tool calls" | Use the Approval drawer (or `Ctrl+K` Command Palette if hidden) |
| "Run read-only / don't edit files" | `/permissions plan` |
| "Run supervised with approval prompts" | `/permissions regular` |
| "Run unattended" | `/permissions yolo` — explicitly flag that it skips local tool prompts (account connections set to "Asks first" still prompt) |
| "Why did `/pause` not work?" | `/pause` was removed in v0.4.2; use `/kill` (or `Esc`) to cancel |
