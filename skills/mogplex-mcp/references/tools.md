# Mogplex MCP — Complete 32-Tool Reference

All tools enforce strict schemas (`additionalProperties: false`) and return:

```json
{
  "content": [{ "type": "text", "text": "..." }],
  "structuredContent": {},
  "isError": false
}
```

On API failure, `isError` is `true` and `structuredContent` is `{ "error": { "code", "status", "message", "suggestion" } }`.
Required parameters are marked in **bold**. Annotations are listed as `readOnly / destructive / idempotent`.

---

## 1. Discovery & Sandboxes (8 tools)

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_list_repos` | `readOnly` | `query?: string`, `limit?: int (1–200, def 100)` | `{ repos: Repo[] }` (includes `hidden: true` repos) |
| `mogplex_list_agents` | `readOnly` | `{}` | `{ agents: Agent[] }` (owned + `preset:<NAME>`) |
| `mogplex_list_skills` | `readOnly` | `query?: string (1–500)`, `repoId?: uuid`, `limit?: int (1–200, def 50)` | `{ skills: SkillSummary[], total: number }` |
| `mogplex_get_skill` | `readOnly` | **`slug: string`** (1–200, optional leading `$`), `repoId?: uuid` | `{ skill: Skill }` (includes full `content`) |
| `mogplex_list_models` | `readOnly` | `{}` | `{ models: Model[] }` (includes `reasoning: { supported, efforts, defaultEffort }`) |
| `mogplex_list_sandboxes` | `readOnly` | `repoId?: string`, `status?: string`, `limit?: int (1–200, def 100)` | `{ sandboxes: Sandbox[] }` |
| `mogplex_create_sandbox` | `idempotent` | **`repoId: string`**, `baseBranch?: string`, `workingBranch?: string`, `createBranch?: boolean`, `rootDirectory?: string \| null` | `{ sandbox: Sandbox }` (waits for launch readiness; requires Full access) |
| `mogplex_get_sandbox_logs` | `readOnly` | **`sandboxId: string`** (Mogplex record `id`, not provider `sandbox_id`) | `{ sandbox: Sandbox & { install_log, dev_log }, lifecycle_events }` |

---

## 2. Repository Sandbox Environment Variables (3 tools)

These manage **Mogplex repository sandbox settings** (`repos.sandbox_env_vars`), not Vercel projects. Do not pass `target` or `type`.

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_list_env_vars` | `readOnly` | **`repoId: string`** | `{ envVars: EnvVarMeta[] }` (keys & metadata only, never values) |
| `mogplex_set_env_var` | `destructive, idempotent` | **`repoId: string`**, **`key: string`** (1–256, `/^[A-Za-z_]\w*$/`), **`value: string`** (max 65,536) | `{ action: "created" \| "updated", key, updatedCount: 1 }` (requires Full access) |
| `mogplex_delete_env_var` | `destructive, idempotent` | **`repoId: string`**, **`key: string`** (1–256) | `{ key, deletedCount: 1 }` (requires Full access) |

---

## 3. Flow Automations & PR Reviews (16 tools)

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_get_automation_schema` | `readOnly` | `{}` | `{ graphSchema, examples: { scheduledTask, oneTimeTask }, instructions }` |
| `mogplex_validate_automation` | `readOnly` | **`installationId: int >= 1`**, **`graph: FlowGraph`** | `{ validation: FlowConfigurationValidation }` (`isError: !validation.valid`) |
| `mogplex_list_automations` | `readOnly` | `limit?: int (1–100, def 50)`, `cursor?: string` (opaque base64url) | `{ automations: AutomationSummary[], nextCursor: string \| null }` |
| `mogplex_get_automation` | `readOnly` | **`automationId: string`** | `{ automation: Automation }` (`draftGraph`, `publishedVersion`, `managedByAgentId`, `runSummary`) |
| `mogplex_create_automation` | `write` | **`installationId: int >= 1`**, `name?: string`, `description?: string \| null`, `notes?: string \| null`, `graph?: FlowGraph`, `publish?: boolean` (def `false`) | `{ automation: Automation }` (requires Full access) |
| `mogplex_update_automation` | `idempotent` | **`automationId: string`**, `name?: string`, `description?: string \| null`, `notes?: string \| null`, `installationId?: int >= 1`, `graph?: FlowGraph` | `{ automation: Automation }` (requires Full access) |
| `mogplex_publish_automation` | `write` | **`automationId: string`** | `{ automation: Automation }` (requires Full access) |
| `mogplex_delete_automation` | `destructive, idempotent` | **`automationId: string`** | `{ deleted: true, automationId, name }` (`409 CONFLICT` if active runs or agent-managed) |
| `mogplex_set_automation_model` | `idempotent` | **`automationId: string`**, **`nodeId: string`**, **`modelId: string \| null`** *(always required; pass the node's current `modelOverride` to keep it, or `null` to clear)*, `reasoningEffortOverride?: "none" \| "minimal" \| "low" \| "medium" \| "high" \| "xhigh" \| null` *(omit to keep current, `null` to clear; snapped at runtime, ignored on non-thinking models)*, `publish?: boolean` | `{ automation: Automation }` (requires Full access) |
| `mogplex_test_automation` | `idempotent` | **`automationId: string`**, **`repoId: string`**, `input?: Record<string, unknown>`, `idempotencyKey?: string` (max 200; auto `mcp-test:<uuid>`) | `{ run: TriggerRunResult & { test: true, message } }` (real billed execution of saved draft; requires Full access) |
| `mogplex_trigger_automation` | `idempotent` | **`automationId: string`**, **`repoId: string`**, `input?: Record<string, unknown>`, `idempotencyKey?: string` (max 200; auto `mcp:<uuid>`) | `{ run: { automationId, versionId, versionNumber, jobRunId, workingBranch, outcome, reason, replayed, started, status, runtime } }` |
| `mogplex_list_automation_runs` | `readOnly` | **`automationId: string`**, `limit?: int (1–50, def 20)` | `{ runs: FlowRunRecord[] }` |
| `mogplex_get_automation_run_logs` | `readOnly` | **`automationId: string`**, **`runId: string`** | `{ run: FlowRunDetail }` (node runs, dispatch events, AI calls/events, errors, usage, findings) |
| `mogplex_get_automation_run_artifact` | `readOnly` | **`automationId: uuid`**, **`runId: uuid`**, **`path: string`** (`/^\.mogplex\/artifacts\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.json$/`) | `{ artifact: { automationId, jobRunId, repoId, path, branch, commitSha, pinned: false, content } }` |
| `mogplex_cancel_automation_run` | `destructive, idempotent, openWorld` | **`automationId: uuid`**, **`runId: uuid`** | `{ ok: true, automationId, runId, status: "cancelled", cancelRequestedAt, cancelledAt, cancelReason, cancelError, runtimeProvider, runtimeRunId, aiCallsCancellationRequested, releasedJobs }` |
| `mogplex_rerun_pr_review` | `write` | **`repoId: string`**, **`prNumber: int >= 1`** | `{ queued, jobRunId, prNumber, repoId, started, deferred, reason, status, runtimeProvider, runtimeRunId, workflowRunId, versionFallbackUsed }` |

---

## 4. One-Off Agent Runs (5 tools)

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_start_agent_run` | `idempotent` | **`prompt: string`** (1–100,000), `repoId?: string` *(required unless `agentId` is repo-bound)*, `harness?: "mogplex" \| "codex" \| "claude-code"`, `baseBranch?: string`, `workingBranch?: string`, `createBranch?: boolean`, `rootDirectory?: string \| null`, `agentId?: string` (UUID or `preset:<NAME>`), `delivery?: "pr" \| "branch" \| "commit"`, `mode?: "SAFE" \| "AUTO" \| "YOLO"` (Codex/Claude Code only; def `"AUTO"`), `reasoningEffort?: "none" \| "minimal" \| "low" \| "medium" \| "high" \| "xhigh" \| null` *(inherits agent → account default → `"medium"`; invalid values fail `400`, non-thinking models ignore it)*, `idempotencyKey?: string` (max 200; auto `mcp:<uuid>`) | `{ run: RunDetail & { replayed: boolean } }` (requires Full access) |
| `mogplex_get_run` | `readOnly` | **`runId: string`** | `{ run: RunDetail }` (statuses: `pending`, `streaming`, `success`, `failed`, `cancelled`, `awaiting_input`) |
| `mogplex_get_run_events` | `readOnly` | **`runId: string`**, `limit?: int (1–200, def 100)` | `{ run: RunDetail, events: PresentedAiCallEvent[] }` (oldest-first, redacted) |
| `mogplex_cancel_run` | `destructive, idempotent` | **`runId: string`** | `{ run: RunDetail, status, alreadyTerminal: boolean }` |
| `mogplex_get_run_artifact` | `readOnly` | **`runId: string`**, **`path: string`** (`/^\.mogplex\/artifacts\/[a-zA-Z0-9][a-zA-Z0-9_-]*\.json$/`) | `{ artifact: { runId, repoId, path, branch, commitSha, pinned: boolean, content } }` |
