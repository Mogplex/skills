---
name: mogplex-mcp
description: Connect to and operate the hosted Mogplex MCP server (`https://mogplex.com/api/v1/mogplex/mcp`) across all 32 tools for repos, sandbox env vars, agents, skills, models, sandboxes, Flow automations, PR review reruns, and one-off agent runs. Use whenever an agent or user wants to install, authenticate, troubleshoot, or invoke Mogplex MCP tools from Claude Code, Cursor, Codex, OpenCode, or any Streamable HTTP MCP client.
license: MIT
metadata:
  author: Mogplex
  version: "1.0.0"
---

# Mogplex MCP

The hosted Mogplex MCP server exposes **32 user-scoped tools** over **stateless Streamable HTTP** (MCP protocol `2025-11-25`) at:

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
- `mogplex_list_skills` / `mogplex_get_skill` → discover Mogplex library skills (invoke inside run prompts via `$handle`).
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

### 4. Sandboxes & Repository Sandbox Env Vars
- Inspect sandboxes with `mogplex_list_sandboxes` and `mogplex_get_sandbox_logs` (pass the Mogplex record `id`, **not** the provider `sandbox_id`). Provision or reuse one with `mogplex_create_sandbox`.
- Manage repo sandbox environment variables with `mogplex_list_env_vars` (keys/metadata only, never values), `mogplex_set_env_var`, and `mogplex_delete_env_var`.
- **Critical gotcha:** `mogplex_*_env_var` operates on **Mogplex repository sandbox settings** — it does **not** touch Vercel and requires no Vercel connection. Do **not** send legacy `target` or `type` fields (they are rejected with `400 BAD_REQUEST`).
- **Execution boundary:** Sandboxes are compute runtimes; coding worktrees are per-task checkouts. Public MCP exposes sandbox operations only — do not look for `spawn_worktree`, `archive_worktree`, `prune_worktree`, or `spawn_subagent` tools.

## Security & Safety Guardrails

- **Access boundaries:** OAuth 2.1 tokens have interactive access. PATs restricted to **Automations only** (or acting on teams with `Automations only` key access) can only read, cancel runs, and call `mogplex_trigger_automation` on API-triggered flows; other write tools fail with `403 AUTOMATION_REQUIRED`.
- **Confirm before destructive or high-impact writes:** Ask the user before calling `mogplex_delete_automation` (permanent; fails `409 CONFLICT` if runs are in-flight or agent-managed), `mogplex_delete_env_var`, `mogplex_set_env_var`, `mogplex_publish_automation`, or `mogplex_cancel_run` / `mogplex_cancel_automation_run` on long-running work.
- **Tool schemas are strict:** Every tool sets `additionalProperties: false` — unknown arguments fail with JSON-RPC `-32602`.
- **Structured errors:** API errors return `isError: true` with `structuredContent.error = { code, status, message, suggestion }`. Use `suggestion` to recover cleanly.

## Detailed References

Load these files on demand for exact parameter schemas, Flow authoring rules, or client configs:
- [Complete 32-Tool Reference](references/tools.md)
- [Flow Automations Workflow, Schema & Artifacts](references/automations-workflow.md)
- [Client Installation, OAuth 2.1, PATs & Troubleshooting](references/install-and-auth.md)
