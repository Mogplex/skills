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

---

## 2. Agents, Skills & Models

| Method | Path | Scope | Key Access | Status | Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `GET` | `/agents` | `read` | Any | `200` | — | `{ agents: [{ id, name, slug, model, harness, reasoningEffort, description, category, preset }] }` |
| `GET` | `/skills` | `read` | Any | `200` | `?q=&repoId=<uuid>&limit=1..200` (def 50) | `{ skills: [{ slug, name, description, tags, source }], total }` |
| `GET` | `/skills/{slug}` | `read` | Any | `200` | `?repoId=<uuid>` | `{ skill: { slug, name, description, tags, source, content } }` |
| `GET` | `/models` | `read` | Any | `200` | — | `{ models: [{ id, provider, name, contextLength, capabilities, reasoning: { supported, efforts, defaultEffort }, pricing: { input, output } }] }` |

---

## 3. Sandboxes

| Method | Path | Scope | Key Access | Status | Query / Body | `data` Shape |
| --- | --- | --- | --- | --- | --- | --- |
| `GET` | `/sandboxes` | auth | Any | `200` | `?repo_id=&status=&limit=1..200` (def 100) | `{ sandboxes: Sandbox[] }` |
| `POST` | `/sandboxes` | `write` | Full | `202` | `{ repoId, baseBranch?, workingBranch?, createBranch?, rootDirectory?, restoreSnapshotId?, restoreSnapshotProjectId?, restoreSnapshotTeamId? }` | `{ sandbox: Sandbox }` |
| `GET` | `/sandboxes/{sandboxId}/logs` | `read` | Any | `200` | — | `{ sandbox: Sandbox & { install_log, dev_log }, lifecycle_events }` |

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
- `RunDetail.status`: `"pending" | "streaming" | "awaiting_input" | "success" | "failed" | "cancelled"`.

---

## 6. External MCP Sync & Hosted MCP Transport

| Method | Path | Scope | Key Access | Status | Notes |
| --- | --- | --- | --- | --- | --- |
| `GET` | `/mcp/servers` | `read` | Any | `200` | `{ servers: [{ name, enabled, config }] }` — **Sensitive:** contains decrypted env/auth headers for CLI sync. |
| `POST` / `OPTIONS` | `/mcp` | per-tool | per-tool | `200`/`202`/`204` | Hosted Mogplex MCP server (Streamable HTTP JSON-RPC 2.0, `GET` returns `405`). |
