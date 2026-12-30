---
name: mogplex-mcp
description: Connect to and operate the hosted Mogplex MCP server (`https://mogplex.com/api/v1/mogplex/mcp`) across all 64 tools for repos, sandbox env vars, project settings, agents, skills, rules, models, sandboxes, Flow automations, PR review reruns, one-off agent runs, failure diagnostics, connections, team members, and billing/usage. Use whenever an agent or user wants to install, authenticate, troubleshoot, or invoke Mogplex MCP tools from Claude Code, Cursor, Codex, OpenCode, or any Streamable HTTP MCP client.
license: MIT
metadata:
  author: Mogplex
  version: "2.0.0"
---

# Mogplex MCP

The hosted Mogplex MCP server exposes **64 user-scoped tools** over **stateless Streamable HTTP** (MCP protocol `2025-11-25`) at:

```text
https://mogplex.com/api/v1/mogplex/mcp
```

**Important transport facts:**
- Use the exact apex URL `https://mogplex.com/api/v1/mogplex/mcp` — never `www.mogplex.com` (a `308` redirect strips `Authorization`), `app.mogplex.com`, or `api.mogplex.com`.
- Only `POST` (JSON-RPC 2.0) and `OPTIONS` (CORS) are supported; `GET` returns `405`. There is no SSE stream on `/mcp`.
- Only **tools** are exposed (`capabilities.tools`). `resources/*` and `prompts/*` are not implemented (`-32601`).
- **Direction distinction:** This skill covers **Mogplex MCP** (your local agent calling Mogplex). For Mogplex calling external services (Supabase, Linear, Notion, etc.), configure **Connections** in the Mogplex web app (`https://docs.mogplex.com/configure-and-extend/connections-and-mcp`).

## Quick Connect

Preferred auth is **OAuth 2.1 + PKCE** (Dynamic Client Registration, scopes `read` and `write`). For headless clients, pass a Personal Access Token (`Authorization: Bearer mog_...`).

- **Claude Code:** `claude mcp add --transport http --scope user mogplex https://mogplex.com/api/v1/mogplex/mcp`, then run `/mcp` and complete browser OAuth.
- **Codex:** `codex mcp add mogplex --url https://mogplex.com/api/v1/mogplex/mcp --oauth-resource https://mogplex.com/api/v1/mogplex/mcp && codex mcp login mogplex`.
- **Cursor / OpenCode / PAT fallback:** See [Install, Auth & Troubleshooting](references/install-and-auth.md).

## Core Agent Workflows

### 1. Discover Workspace Context First
Never guess `repoId`, `installationId`, `agentId`, or `modelId`. Always start with read-only discovery:
- `mogplex_list_repos` → returns `id`, `full_name`, `installation_id`, `default_branch`, `root_directory`, `hidden`.
- `mogplex_list_agents` → returns owned agents and built-in `preset:<NAME>` entries.
- `mogplex_list_skills` / `mogplex_get_skill` → discover Mogplex catalog skills (personal, team, repo overrides, and checked-in `.agents/skills/` / `.claude/skills/` repo files) filtered by `exposeThroughMcp: true`; invoke inside run prompts via `$slug` (or `/slug`).
- `mogplex_list_models` → call when inspecting thinking capability (`reasoning: { supported, efforts, defaultEffort }`) or overriding an agent's default model.

### 2. Start & Track a One-Off Coding Run
1. Call `mogplex_start_agent_run` with `prompt` (and `repoId`, unless `agentId` already names a repo-bound agent). Optionally pass `harness` (`"mogplex" | "codex" | "claude-code"`), `mode` (`"SAFE" | "AUTO" | "YOLO"`, Codex/Claude Code only; default `"AUTO"`), `delivery` (`"pr" | "branch" | "commit"`), `reasoningEffort` (`"none" | "minimal" | "low" | "medium" | "high" | "xhigh" | null`, inherits agent default → account default → `"medium"` on thinking-capable models), `baseBranch`, `workingBranch`, `createBranch`, and `idempotencyKey`.
2. Inspect progress with `mogplex_get_run` and `mogplex_get_run_events` (events are returned oldest-first with secrets redacted).
3. Read structured JSON outputs written under `.mogplex/artifacts/<name>.json` via `mogplex_get_run_artifact`.
4. Stop an active one-off run with `mogplex_cancel_run` (**not** `mogplex_cancel_automation_run`).

### 3. Author Flow Automations Safely (Draft → Validate → Test → Publish)
Always follow this exact sequence when creating or editing Flow automations:
1. Discover `installationId` via `mogplex_list_repos` and `agentId` via `mogplex_list_agents`.
2. Fetch the live graph contract with `mogplex_get_automation_schema` (served in-process, zero HTTP overhead).
3. Validate the proposed graph with `mogplex_validate_automation` (`installationId`, `graph`) until `validation.valid === true`.
4. Save as an **unpublished draft** using `mogplex_create_automation` (`publish: false`) or `mogplex_update_automation`.
5. Run a real draft verification with `mogplex_test_automation` (`automationId`, `repoId`, optional `input`) — note this is a real billed execution of the saved draft.
6. Inspect execution via `mogplex_get_automation_run_logs` (and `mogplex_get_automation_run_artifact` for `.mogplex/artifacts/<name>.json`). Fix and re-test until green.
7. Publish only after verification (and user confirmation when appropriate) via `mogplex_publish_automation`.
8. For scheduled flows: use `scheduleRunAt` (ISO-8601 UTC) for one-time runs and `scheduleCron` for recurring schedules.
9. To cancel an automation run, use `mogplex_cancel_automation_run` (requires both `automationId` and `runId`).

### 4. Sandboxes, Project Settings & Repository Sandbox Env Vars
- Inspect sandboxes with `mogplex_list_sandboxes` and `mogplex_get_sandbox_logs` (pass the Mogplex record `id`, **not** the provider `sandbox_id`). Provision or reuse one with `mogplex_create_sandbox`, and manage compute lifecycle with `mogplex_resume_sandbox`, `mogplex_stop_sandbox` (pass `discardChanges: true` only after user confirmation if uncommitted changes exist), and `mogplex_delete_sandboxes` (permanent — confirm first).
- Read and update saved repo sandbox settings (`runtime`, `rootDirectory`, `installCommand`, `devCommand`, `devPort`) with `mogplex_get_project_settings` and `mogplex_update_project_settings` (never pass `[redacted]` back into commands).
- Manage repo sandbox environment variables with `mogplex_list_env_vars` (keys/metadata only, never values), `mogplex_set_env_var`, and `mogplex_delete_env_var`.
- **Critical gotcha:** `mogplex_*_env_var` operates on **Mogplex repository sandbox settings** — it does **not** touch Vercel and requires no Vercel connection. Do **not** send legacy `target` or `type` fields (they are rejected with `400 BAD_REQUEST`).
- **Execution boundary:** Sandboxes are compute runtimes; coding worktrees are per-task checkouts. Public MCP exposes sandbox operations only — do not look for `spawn_worktree`, `archive_worktree`, `prune_worktree`, or `spawn_subagent` tools.

### 5. Diagnose Failures & Inspect Timelines
- Start with `mogplex_resolve_subject` (by id, branch, repo, session title, automation name, or PR `#42`) or `mogplex_find_recent_failures`, then call `mogplex_explain_failure` for a combined chronological root-cause analysis.
- Drill deeper with `mogplex_get_run_timeline`, `mogplex_get_sandbox_timeline`, `mogplex_get_trigger_run`, `mogplex_get_review_progress`, `mogplex_get_trigger_trace`, and `mogplex_list_platform_jobs`. Never pass raw provider or Trigger run IDs as `subject.id`.

### 6. Manage Models, Configurations (Agents, Skills, Rules), Connections, Team & Billing
- **Models:** Toggle catalog models with `mogplex_enable_model` and update primary or per-surface defaults (`chat`, `slack`, `cli`, `control`, `agents`) with `mogplex_set_default_model`.
- **Skills (Port.io `_ai_skill`-aligned):**
  - Read with `mogplex_list_skills` (summaries with `id`, `slug`, `files` keys, `license`, `compatibility`, `allowedTools`, `metadata`, `exposeThroughAgents`, `exposeThroughMcp`, `teamId`, `source`, `filePath`) and `mogplex_get_skill` (full `instructions`, `content` alias, and `files` map). Only skills with `exposeThroughMcp: true` appear in reads.
  - Create/update/delete with `mogplex_create_skill`, `mogplex_update_skill`, and `mogplex_delete_skill`. Writes accept `instructions` (or alias `content`), bundled supporting `files` (safe relative POSIX paths like `references/api.md`), `license`, `compatibility`, `allowedTools`, `metadata`, `exposeThroughAgents`, `exposeThroughMcp`, `teamId` (team-shared), and `repoId` (project-specific override).
  - `mogplex_update_skill` and `mogplex_delete_skill` accept **either a DB UUID or a catalog `slug`** in `skillId` (pass `repoId` when targeting a project skill or toggling `excluded`). Checked-in `repo_file` skills (`.agents/skills/` or `.claude/skills/`) are read-only and return `400 BAD_REQUEST` on write/delete.
- **Agents & Rules:** Create, update, and delete custom agents (`mogplex_create_agent`, `mogplex_update_agent`, `mogplex_delete_agent`) and rules (`mogplex_list_rules`, `mogplex_create_rule`, `mogplex_update_rule`, `mogplex_delete_rule`).
- **Connections:** Inspect with `mogplex_list_connections`, verify health with `mogplex_test_connection`, and adjust approval modes (`auto`/`ask` and per-tool overrides) with `mogplex_set_connection_approval_mode`.
- **Team & billing (read-only):** Inspect teams/members with `mogplex_list_members`, spendable credit balance with `mogplex_get_balance`, and capacity/agent run totals with `mogplex_get_usage`.

## Security & Safety Guardrails

- **Access boundaries:** OAuth 2.1 tokens have interactive access. PATs restricted to **Automations only** (or acting on teams with `Automations only` key access) can only read, cancel runs, and call `mogplex_trigger_automation` on API-triggered flows; other write tools fail with `403 AUTOMATION_REQUIRED`.
- **Confirm before destructive or high-impact writes:** Ask the user before calling `mogplex_delete_automation` (permanent; fails `409 CONFLICT` if runs are in-flight or agent-managed), `mogplex_delete_sandboxes`, `mogplex_stop_sandbox` with `discardChanges: true`, `mogplex_delete_agent`, `mogplex_delete_skill`, `mogplex_delete_rule`, `mogplex_delete_env_var`, `mogplex_set_env_var`, `mogplex_set_connection_approval_mode` (when relaxing approvals), sharing agents/skills or creating/updating team-scoped rules (`teamId`), `mogplex_publish_automation`, or `mogplex_cancel_run` / `mogplex_cancel_automation_run` on long-running work.
- **Tool schemas are strict:** Every tool sets `additionalProperties: false` — unknown arguments fail with JSON-RPC `-32602`.
- **Structured errors:** API errors return `isError: true` with `structuredContent.error = { code, status, message, suggestion }`. Use `suggestion` to recover cleanly.

## Detailed References

Load these files on demand for exact parameter schemas, Flow authoring rules, or client configs:
- [Complete 64-Tool Reference](references/tools.md)
- [Flow Automations Workflow, Schema & Artifacts](references/automations-workflow.md)
- [Client Installation, OAuth 2.1, PATs & Troubleshooting](references/install-and-auth.md)
