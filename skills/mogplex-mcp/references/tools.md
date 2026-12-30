# Mogplex MCP — Complete 64-Tool Reference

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

## 1. Discovery & Sandboxes (11 tools)

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_list_repos` | `readOnly` | `query?: string`, `limit?: int (1–200, def 100)` | `{ repos: Repo[] }` (includes `hidden: true` repos) |
| `mogplex_list_agents` | `readOnly` | `{}` | `{ agents: Agent[] }` (owned + `preset:<NAME>`) |
| `mogplex_list_skills` | `readOnly` | `query?: string (1–500)`, `repoId?: uuid`, `limit?: int (1–200, def 50)` | `{ skills: SkillSummary[], total: number }` — filtered by `exposeThroughMcp: true`; each summary includes `id` (`uuid \| null` for `repo_file`), `slug`, `name`, `description`, `files` (`string[]` of relative paths), `license`, `compatibility`, `allowedTools`, `metadata`, `exposeThroughAgents`, `exposeThroughMcp`, `teamId`, `tags`, `source` (`"library" \| "team" \| "repo" \| "repo_file"`), and `filePath?` |
| `mogplex_get_skill` | `readOnly` | **`slug: string`** (1–200, optional leading `$`), `repoId?: uuid` | `{ skill: Skill }` — filtered by `exposeThroughMcp: true`; includes `id`, `slug`, `name`, `description`, `instructions` (canonical Port field), `content` (alias), `files` (`Record<string, string>`), `license`, `compatibility`, `allowedTools`, `metadata`, `exposeThroughAgents`, `exposeThroughMcp`, `teamId`, `tags`, `source`, and `filePath?` |
| `mogplex_list_models` | `readOnly` | `{}` | `{ models: Model[] }` (includes `reasoning: { supported, efforts, defaultEffort }`) |
| `mogplex_list_sandboxes` | `readOnly` | `repoId?: string`, `status?: string`, `limit?: int (1–200, def 100)` | `{ sandboxes: Sandbox[] }` |
| `mogplex_create_sandbox` | `idempotent` | **`repoId: string`**, `baseBranch?: string`, `workingBranch?: string`, `createBranch?: boolean`, `rootDirectory?: string \| null` | `{ sandbox: Sandbox }` (waits for launch readiness; requires Full access) |
| `mogplex_get_sandbox_logs` | `readOnly` | **`sandboxId: string`** (Mogplex record `id`, not provider `sandbox_id`) | `{ sandbox: Sandbox & { install_log, dev_log }, lifecycle_events }` |
| `mogplex_resume_sandbox` | `idempotent` | **`sandboxId: string`**, `teamId?: string` | `{ sandbox }` (resumes paused/stopped persistent sandbox; requires Full access) |
| `mogplex_stop_sandbox` | `destructive, idempotent` | **`sandboxId: string`**, `discardChanges?: boolean`, `teamId?: string` | `{ sandbox }` (`409 CONFLICT` on uncommitted changes unless `discardChanges: true`; requires Full access) |
| `mogplex_delete_sandboxes` | `destructive, idempotent` | **`ids: string[]`** (min 1), `teamId?: string` | `{ deletedIds, ... }` (permanent deletion; confirm first; requires Full access) |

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

---

## 5. Failure Diagnostics (9 tools)

All diagnostic tools are read-only and return sanitized, workspace-scoped records. `subject` is `{ kind: "sandbox" | "agent_run" | "control_session" | "automation_run" | "pr_review", id: string }` (from `mogplex_resolve_subject` or `mogplex_find_recent_failures`, or `#<prNumber>` for `pr_review`).

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_resolve_subject` | `readOnly` | `hint?: string`, `kind?: DiagnoseSubjectKind`, `teamId?: string` | Resolved subject ref + candidate matches (falls back to most recent failure) |
| `mogplex_find_recent_failures` | `readOnly` | `kind?: DiagnoseSubjectKind`, `since?: ISO-8601`, `teamId?: string` | Recent failed sandboxes, agent runs, Control sessions, automation runs, and PR reviews (newest first) |
| `mogplex_explain_failure` | `readOnly` | **`subject: { kind, id }`**, `teamId?: string` | Chronological merged timeline, first bad event, classified root cause, suggested fixes, evidence links |
| `mogplex_get_run_timeline` | `readOnly` | **`subject: { kind, id }`**, `teamId?: string` | Sanitized AI call timeline, token/cost summary, dispatch events, and node runs |
| `mogplex_get_sandbox_timeline` | `readOnly` | **`subject: { kind, id }`**, `teamId?: string` | Sanitized diagnostic fields, newest-first lifecycle events, sanitized install/dev log tails, provider liveness |
| `mogplex_get_trigger_run` | `readOnly` | **`subject: { kind, id }`**, `teamId?: string` | Sanitized background job run status, attempts, duration, cost, cancel reason, and errors |
| `mogplex_get_review_progress` | `readOnly` | **`subject: { kind, id }`**, `teamId?: string` | PR review checkpoint progress: step count, tool-call totals, in-flight tools, deadline/timeout status |
| `mogplex_get_trigger_trace` | `readOnly` | **`subject: { kind, id }`**, `teamId?: string` | Sanitized error spans and `console.error` lines from linked background job traces |
| `mogplex_list_platform_jobs` | `readOnly` | **`subject: { kind, id }`**, `teamId?: string` | Whether platform jobs (reaper, auto-pause, billing check, worker VM loss, zombie reaper) touched the subject |

---

## 6. Models & Configurations: Agents, Skills & Rules (12 tools)

All write tools in this section require **Full access** (`write` scope).

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_enable_model` | `idempotent` | **`modelId: string`**, **`enabled: boolean`**, `teamId?: string` | Updated model catalog enabled state |
| `mogplex_set_default_model` | `idempotent` | **`modelId: string`**, `surfaces?: ("chat" \| "slack" \| "cli" \| "control" \| "agents")[]`, `teamId?: string` | Updated primary or per-surface default model |
| `mogplex_create_agent` | `write` | **`name: string`** (1–60), **`category: string`**, `description?: string \| null`, `systemPrompt?: string \| null`, `model?: string \| null`, `harness?: "mogplex" \| "claude-code" \| "codex" \| null`, `reasoningEffort?: ReasoningEffort \| null`, `repoId?: string \| null`, `baseBranch?: string \| null`, `deliveryMode?: "pr" \| "branch" \| "commit" \| null`, `skillIds?: string[]`, `ruleIds?: string[]`, `trigger?: AgentTrigger \| null`, `teamId?: string \| null` | Created agent record (confirm before setting `teamId`) |
| `mogplex_update_agent` | `idempotent` | **`agentId: string`**, optional `name`, `category`, `description`, `systemPrompt`, `model`, `harness`, `reasoningEffort`, `repoId`, `baseBranch`, `deliveryMode`, `skillIds`, `ruleIds`, `trigger`, `teamId` | Updated agent record (`teamId`/`trigger` changes are owner-only; teammates editing shared agents preserve existing linked `skillIds` while new links must be owned or team-shared) |
| `mogplex_delete_agent` | `destructive, idempotent` | **`agentId: string`** | Deleted agent confirmation (permanent; also removes managed trigger automation) |
| `mogplex_create_skill` | `write` | **`name: string`** (max 200), `instructions?: string` *(or `content?: string`; one required)*, `description?: string \| null` (max 1,024), `type?: "runbook" \| "tool" \| "prompt" \| "workflow"`, `model?: string`, `tags?: string[]`, `files?: Record<string, string>` *(safe relative POSIX paths → UTF-8 text)*, `license?: string \| null` (max 200), `compatibility?: string \| null` (max 500), `allowedTools?: string[]`, `metadata?: Record<string, string>`, `exposeThroughAgents?: boolean` (def `true`), `exposeThroughMcp?: boolean` (def `true`), `teamId?: string \| null` *(share with team; confirm first)*, `repoId?: string` *(create project-specific override)* | Created global, team, or project-specific skill |
| `mogplex_update_skill` | `idempotent` | **`skillId: string`** *(DB UUID **or** catalog slug)*, `repoId?: string`, `name?: string`, `instructions?: string`, `content?: string`, `description?: string \| null`, `type?: SkillType`, `model?: string \| null`, `tags?: string[]`, `files?: Record<string, string>`, `license?: string \| null`, `compatibility?: string \| null`, `allowedTools?: string[]`, `metadata?: Record<string, string>`, `exposeThroughAgents?: boolean`, `exposeThroughMcp?: boolean`, `teamId?: string \| null`, `excluded?: boolean` | Updated skill or project exclusion toggle (`repoId` + `excluded`); checked-in `repo_file` skills are read-only (`400 BAD_REQUEST`) |
| `mogplex_delete_skill` | `destructive, idempotent` | **`skillId: string`** *(DB UUID **or** catalog slug)*, `repoId?: string` | Deleted skill confirmation (permanent; checked-in `repo_file` skills are read-only and return `400 BAD_REQUEST`) |
| `mogplex_list_rules` | `readOnly` | `scope?: "global" \| "team" \| "project" \| "linked"`, `teamId?: string`, `repoId?: string` | `{ rules: Rule[] }` |
| `mogplex_create_rule` | `write` | **`name: string`** (max 200), `content?: string`, `type?: string`, `scope?: "global" \| "team" \| "project" \| "linked"`, `teamId?: string`, `repoId?: string` | Created rule (confirm before creating `team`-scoped rules) |
| `mogplex_update_rule` | `idempotent` | **`ruleId: string`**, `name?: string`, `content?: string`, `type?: string`, `scope?: RuleScope`, `teamId?: string \| null`, `repoId?: string \| null`, `excluded?: boolean` | Updated rule or project exclusion toggle (`repoId` + `excluded`) |
| `mogplex_delete_rule` | `destructive, idempotent` | **`ruleId: string`** | Deleted rule confirmation (permanent) |

---

## 7. Project Settings, Connections, Team & Billing (8 tools)

| Tool | Annotations | Parameters | `structuredContent` |
| --- | --- | --- | --- |
| `mogplex_get_project_settings` | `readOnly` | **`repoId: string`**, `teamId?: string` | Saved sandbox settings: `runtime`, `rootDirectory`, redacted `installCommand` / `devCommand`, `devPort`, env sync scope, env var names |
| `mogplex_update_project_settings` | `idempotent` | **`repoId: string`**, `runtime?: Runtime \| null`, `installCommand?: string \| null`, `devCommand?: string \| null`, `devPort?: int (1–65535) \| null`, `rootDirectory?: string \| null`, `teamId?: string` | Updated repository sandbox settings (compare-and-swap; never pass `[redacted]`; requires Full access) |
| `mogplex_list_connections` | `readOnly` | `{}` | Saved connections with names, kinds, presets, health status, and approval modes (never returns credentials/tokens) |
| `mogplex_test_connection` | `readOnly, openWorld` | **`id: string`** | Connection health test result and refreshed tool catalog (never returns credentials) |
| `mogplex_set_connection_approval_mode` | `destructive, idempotent` | **`id: string`**, `approvalMode?: "auto" \| "ask"`, `tools?: Record<string, "auto" \| "ask" \| "off" \| null>` | Updated connection approval mode and per-tool MCP overrides (confirm before relaxing; requires Full access) |
| `mogplex_list_members` | `readOnly` | `teamId?: string` | Team members and pending invites (no invite tokens), or list of user's teams when `teamId` is omitted |
| `mogplex_get_balance` | `readOnly` | `teamId?: string` | Workspace billing balance, plan status, and spendable credit summary (read-only; no Stripe IDs) |
| `mogplex_get_usage` | `readOnly` | `teamId?: string` | Capacity usage (concurrency, retained data, open reservations, recent costs) and agent run usage totals |
