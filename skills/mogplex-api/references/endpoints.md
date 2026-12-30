# Mogplex v1 HTTP REST API — Complete Endpoint Reference

Base URL: `https://mogplex.com/api/v1/mogplex`
Auth header: `Authorization: Bearer mog_...` (PAT for REST routes; OAuth 2.1 or PAT for `POST /mcp`)
Envelope: `{ "ok": true, "data": ... }` (except `GET /runs/{runId}/events/stream` which returns `text/event-stream`, and `POST /mcp` which returns JSON-RPC 2.0).

---

## 1. Repositories & Sandbox Environment Variables

| Method | Path | Scope | Key Access | Status | Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `GET` | `/repos` | auth | Any | `200` | `?q=&id=<uuid>&limit=1..200` (def 100) | `{ repos: [{ id, full_name, installation_id, default_branch, root_directory, hidden }] }` |
| `GET` | `/repos/{repoId}/env-vars` | `read` | Any | `200` | — | `{ envVars: [{ id, key, target: ["sandbox"], type: "sandbox", updatedAt: null }] }` (keys only, never values) |
| `POST` | `/repos/{repoId}/env-vars` | `write` | Full | `200` | `{ key, value }` (do NOT pass `target`/`type` → `400`) | `{ action: "created" \| "updated", key, updatedCount: 1 }` |
| `DELETE` | `/repos/{repoId}/env-vars` | `write` | Full | `200` | `{ key }` | `{ key, deletedCount: 1 }` |
| `GET` | `/repos/{repoId}/settings` | `read` | Any | `200` | `?teamId=<uuid>` | Saved sandbox settings (`runtime`, `rootDirectory`, redacted commands, `devPort`, env var names) |
| `PUT` | `/repos/{repoId}/settings` | `write` | Full | `200` | `{ runtime?, installCommand?, devCommand?, devPort?, rootDirectory?, teamId? }` | Updated sandbox settings (compare-and-swap; never send `[redacted]`) |

---

## 2. Agents, Skills, Rules & Models

| Method | Path | Scope | Key Access | Status | Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `GET` | `/agents` | `read` | Any | `200` | — | `{ agents: [{ id, name, slug, model, harness, reasoningEffort, description, category, preset }] }` |
| `POST` | `/agents` | `write` | Full | `201` | `{ name, category, description?, systemPrompt?, model?, harness?, reasoningEffort?, repoId?, baseBranch?, deliveryMode?, skillIds?, ruleIds?, trigger?, teamId? }` | Created agent record |
| `PUT` | `/agents/{agentId}` | `write` | Full | `200` | Partial agent write fields (`teamId`/`trigger` owner-only; shared-agent edits preserve existing `skillIds` while newly added skills must be owned or team-shared) | Updated agent record |
| `DELETE` | `/agents/{agentId}` | `write` | Full | `200` | — | Deleted agent confirmation (removes managed trigger automation) |
| `GET` | `/skills` | `read` | Any | `200` | `?q=&repoId=<uuid>&limit=1..200` (def 50) | `{ skills: [{ id, slug, name, description, files, license, compatibility, allowedTools, metadata, exposeThroughAgents, exposeThroughMcp, teamId, tags, source, filePath? }], total }` (filtered by `exposeThroughMcp: true`; `id` is `null` for `repo_file`; `files` is sorted relative path keys) |
| `POST` | `/skills` | `write` | Full | `201` | `{ name, instructions? \| content?, description?, type?, model?, tags?, files?, license?, compatibility?, allowedTools?, metadata?, exposeThroughAgents?, exposeThroughMcp?, teamId?, repoId? }` | Created global, team, or project skill (`instructions` or `content` required; `files` keys must be safe relative POSIX paths) |
| `GET` | `/skills/{slug}` | `read` | Any | `200` | `?repoId=<uuid>` | `{ skill: { id, slug, name, description, instructions, content, files, license, compatibility, allowedTools, metadata, exposeThroughAgents, exposeThroughMcp, teamId, tags, source, filePath? } }` (`files` is `Record<string, string>`; filtered by `exposeThroughMcp: true`) |
| `PUT` | `/skills/{slugOrId}` | `write` | Full | `200` | `{ repoId?, name?, instructions?, content?, description?, type?, model?, tags?, files?, license?, compatibility?, allowedTools?, metadata?, exposeThroughAgents?, exposeThroughMcp?, teamId?, excluded? }` | Accepts **UUID or catalog `slug`**. Updated skill or project exclusion toggle (`repoId` + `excluded`). Returns `400 BAD_REQUEST` for read-only checked-in `repo_file` skills. |
| `DELETE` | `/skills/{slugOrId}` | `write` | Full | `200` | `?repoId=<uuid>` | Accepts **UUID or catalog `slug`**. `{ deleted: true, skillId, name, repoId? }`. Returns `400 BAD_REQUEST` for read-only `repo_file` skills. |
| `GET` | `/rules` | `read` | Any | `200` | `?scope=global\|team\|project\|linked&teamId=&repoId=` | `{ rules: Rule[] }` |
| `POST` | `/rules` | `write` | Full | `201` | `{ name, content?, type?, scope?, teamId?, repoId? }` | Created rule |
| `PUT` | `/rules/{ruleId}` | `write` | Full | `200` | `{ name?, content?, type?, scope?, teamId?, repoId?, excluded? }` | Updated rule or project exclusion toggle |
| `DELETE` | `/rules/{ruleId}` | `write` | Full | `200` | — | Deleted rule confirmation |
| `GET` | `/models` | `read` | Any | `200` | — | `{ models: [{ id, provider, name, contextLength, capabilities, reasoning: { supported, efforts, defaultEffort }, pricing: { input, output } }] }` |
| `PUT` | `/models/enabled` | `write` | Full | `200` | `{ modelId, enabled, teamId? }` | Updated model enabled state |
| `PUT` | `/models/default` | `write` | Full | `200` | `{ modelId, surfaces?: ("chat"\|"slack"\|"cli"\|"control"\|"agents")[], teamId? }` | Updated primary or per-surface default model |

**Skills (`_ai_skill`) field notes:**
- `source` is `"repo"` (project DB override), `"repo_file"` (checked-in `.agents/skills/*/SKILL.md` or `.claude/skills/*/SKILL.md` when `repoId` is passed), `"library"` (personal), or `"team"` (`teamId` set).
- `description` max 1,024 chars; `compatibility` max 500 chars; `license` max 200 chars; `name` max 200 chars; `type` is `"runbook"` (default), `"tool"`, `"prompt"`, or `"workflow"`.
- `exposeThroughAgents` (default `true`) controls Mogplex agent visibility; `exposeThroughMcp` (default `true`) controls visibility on `GET /skills` and `GET /skills/{slug}` (and `mogplex_list_skills` / `mogplex_get_skill`).

---

## 3. Sandboxes

| Method | Path | Scope | Key Access | Status | Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `GET` | `/sandboxes` | `read` | Any | `200` | `?repo_id=&status=&limit=1..200` (def 100) | `{ sandboxes: Sandbox[] }` |
| `POST` | `/sandboxes` | `write` | Full | `202` | `{ repoId, baseBranch?, workingBranch?, createBranch?, rootDirectory?, restoreSnapshotId?, restoreSnapshotProjectId?, restoreSnapshotTeamId? }` | `{ sandbox: Sandbox }` |
| `DELETE` | `/sandboxes` | `write` | Full | `200` | `{ ids: string[], teamId? }` | Permanently deletes sandboxes and saved files |
| `GET` | `/sandboxes/{sandboxId}/logs` | `read` | Any | `200` | — | `{ sandbox: Sandbox & { install_log, dev_log }, lifecycle_events }` |
| `POST` | `/sandboxes/{sandboxId}/resume` | `write` | Full | `200` | `{ teamId? }` (optional body) | Resumed persistent sandbox |
| `POST` | `/sandboxes/{sandboxId}/stop` | `write` | Full | `200` | `{ discardChanges?, teamId? }` (optional body) | Stopped sandbox (`409` on uncommitted changes unless `discardChanges: true`) |

*Note:* Pass Mogplex's record `id` (not the underlying provider `sandbox_id`) to `GET /sandboxes/{sandboxId}/logs`.

---

## 4. Flow Automations & PR Reviews

| Method | Path | Scope | Key Access | Status | Headers / Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `GET` | `/automations` | `read` | Any | `200` | `?limit=1..100` (def 50), `?cursor=<base64url>` | `{ automations: AutomationSummary[], nextCursor: string \| null }` |
| `POST` | `/automations` | `write` | Full | `201` | `{ installationId, name?, description?, notes?, graph?, publish? }` | `{ automation: Automation }` |
| `POST` | `/automations/validate` | `read` | Any | `200` | `{ installationId, graph }` | `{ validation: FlowConfigurationValidation }` |
| `GET` | `/automations/{automationId}` | `read` | Any | `200` | — | `{ automation: Automation }` (`draftGraph`, `publishedVersion`, `managedByAgentId`, `runSummary`) |
| `PUT` | `/automations/{automationId}` | `write` | Full | `200` | `{ name?, description?, notes?, installationId?, graph? }` | `{ automation: Automation }` |
| `DELETE` | `/automations/{automationId}` | `write` | Full | `200` | — | `{ deleted: true, automationId, name }` (`409` if active runs or agent-managed) |
| `POST` | `/automations/{automationId}/publish` | `write` | Full | `200` | — | `{ automation: Automation }` |
| `PUT` | `/automations/{automationId}/model` | `write` | Full | `200` | `{ nodeId, modelId: string \| null, reasoningEffortOverride?: ReasoningEffort \| null, publish? }` *(always resend `modelId` — sending `null` clears the model override; omit `reasoningEffortOverride` to leave unchanged, or pass `null` to clear)* | `{ automation: Automation }` |
| `POST` | `/automations/{automationId}/test` | `write` | Full | `202` | **Header `Idempotency-Key`**; `{ repoId, input? }` | `{ run: TriggerRunResult & { test: true, message } }` (real billed draft run) |
| `POST` | `/automations/{automationId}/trigger` | `write` | Any (`api` start event for `automations` keys) | `202` | **Header `Idempotency-Key`**; `{ repoId, input? }` | `{ run: { automationId, versionId, versionNumber, jobRunId, workingBranch, outcome, reason, replayed, started, status, runtime } }` |
| `GET` | `/automations/{automationId}/runs` | `read` | Any | `200` | `?limit=1..50` (def 20) | `{ runs: FlowRunRecord[] }` |
| `GET` | `/automations/{automationId}/runs/{runId}` | `read` | Any | `200` | — | `{ run: FlowRunDetail }` |
| `POST` | `/automations/{automationId}/runs/{runId}/cancel` | `write` | Any | `200` | Path params must be UUIDs | `{ ok: true, automationId, runId, status: "cancelled", cancelRequestedAt, cancelledAt, cancelReason, cancelError, runtimeProvider, runtimeRunId, aiCallsCancellationRequested, releasedJobs }` |
| `GET` | `/automations/{automationId}/runs/{runId}/artifact` | `read` | Any | `200` | UUIDs; `?path=.mogplex/artifacts/<name>.json` | `{ artifact: { automationId, jobRunId, repoId, path, branch, commitSha, pinned: false, content } }` |
| `POST` | `/pr-reviews/rerun` | `write` | Full | `200` | `{ repoId, prNumber }` | `{ queued, jobRunId, prNumber, repoId, started, deferred, reason, status, runtimeProvider, runtimeRunId, workflowRunId, versionFallbackUsed }` |

---

## 5. One-Off Agent Runs

| Method | Path | Scope | Key Access | Status | Headers / Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `POST` | `/runs` | `write` | Full | `202` | **Header `Idempotency-Key`**; `{ prompt, repoId?, harness?, baseBranch?, workingBranch?, createBranch?, rootDirectory?, conversationId?, workspaceSessionId?, mode?, worktreeId?, agentId?, delivery?, reasoningEffort? }` | `RunDetail & { replayed: boolean }` |
| `GET` | `/runs/{runId}` | auth | Any | `200` | — | `{ run: RunDetail }` |
| `GET` | `/runs/{runId}/events` | auth | Any | `200` | `?limit=1..200` (def 100) | `{ run: RunDetail, events: PresentedAiCallEvent[] }` |
| `GET` | `/runs/{runId}/events/stream` | auth | Any | `200` | Header `Last-Event-ID?`; `?limit=1..200` (def 100) | **SSE (`text/event-stream`)** (`maxDuration: 800s`) |
| `POST` | `/runs/{runId}/cancel` | `write` | Any | `200` | — | `{ run: RunDetail, status, alreadyTerminal: boolean }` |
| `GET` | `/runs/{runId}/artifact` | auth | Any | `200` | `?path=.mogplex/artifacts/<name>.json` | `{ artifact: { runId, repoId, path, branch, commitSha, pinned: boolean, content } }` |

**`POST /runs` field notes:**
- `repoId` is required unless `agentId` names a repo-bound agent.
- `harness`: `"mogplex" | "codex" | "claude-code"` (defaults to agent's harness if `agentId` is set, else `"codex"`).
- `mode`: `"SAFE" | "AUTO" | "YOLO"` (Codex / Claude Code only; default `"AUTO"`).
- `delivery`: `"pr" | "branch" | "commit"`.
- `reasoningEffort`: `"none" | "minimal" | "low" | "medium" | "high" | "xhigh" | null` (invalid strings return `400 BAD_REQUEST`; omitted or `null` inherits agent default → account default → `"medium"`). Unsupported levels are not rejected: non-`none` levels round down to the nearest supported lower non-`none` level (or nearest higher if none lower), `none` snaps to the lowest supported level, and non-thinking models silently ignore/omit thinking parameters. `RunDetail` does not echo a separate snapped effort field; inspect `GET /models` (`reasoning.efforts`) beforehand if exact supported levels matter.
- `RunDetail` includes `runId`, `aiCallId`, `sandboxRecordId`, `sandboxId`, `worktreeId`, `repoId`, `harness`, `status` (`"pending" | "streaming" | "awaiting_input" | "success" | "failed" | "cancelled"`), `branch`, `rootDirectory`, `agentId`, `mode`, `eventsUrl`, `cancelUrl`, `createdAt`, `updatedAt`, `error`, `runtime`, and `terminalCommitSha`.

---

## 6. Connections, Billing, Team & Diagnostics

| Method | Path | Scope | Key Access | Status | Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `GET` | `/connections` | `read` | Any | `200` | — | Saved connections metadata, health, approval modes (never secrets) |
| `POST` | `/connections/{connectionId}/test` | `read` | Any | `200` | — | Refreshed connection health & tool catalog |
| `PUT` | `/connections/{connectionId}/approval` | `write` | Full | `200` | `{ approvalMode?: "auto"\|"ask", tools?: Record<string, "auto"\|"ask"\|"off"\|null> }` | Updated connection approval mode and per-tool MCP overrides |
| `GET` | `/billing/balance` | `read` | Any | `200` | `?teamId=<uuid>` | Workspace plan status & credit balance (read-only, no Stripe IDs) |
| `GET` | `/billing/usage` | `read` | Any | `200` | `?teamId=<uuid>` | Capacity usage & roster agent run totals |
| `GET` | `/team/members` | `read` | Any | `200` | `?teamId=<uuid>` | Team members & pending invites (no tokens), or user's teams if `teamId` omitted |
| `GET` | `/diagnose/{action}` | `read` | Any | `200` | `?hint=&kind=&id=&since=&teamId=` | Actions: `resolve-subject`, `recent-failures`, `explain-failure`, `run-timeline`, `sandbox-timeline`, `trigger-run`, `review-progress`, `trigger-trace`, `platform-jobs` |

---

## 7. External MCP Sync & Hosted MCP Transport

| Method | Path | Scope | Key Access | Status | Notes |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/mcp/servers` | `read` | Any | `200` | `{ servers: [{ name, enabled, config }] }` — **Sensitive:** contains decrypted env/auth headers for CLI sync. |
| `POST` / `OPTIONS` | `/mcp` | per-tool | per-tool | `200`/`202`/`204` | Hosted Mogplex MCP server (Streamable HTTP JSON-RPC 2.0, `GET` returns `405`). |
