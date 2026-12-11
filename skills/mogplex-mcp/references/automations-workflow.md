# Flow Automations Workflow, Schema & Artifacts

## Recommended Authoring Sequence

```text
mogplex_list_repos + mogplex_list_agents
  → mogplex_get_automation_schema
  → mogplex_validate_automation (repeat until valid: true)
  → mogplex_create_automation (publish: false)  [or mogplex_update_automation]
  → mogplex_test_automation (real billed draft run)
  → mogplex_get_automation_run_logs (+ mogplex_get_automation_run_artifact)
  → fix & re-test if needed
  → mogplex_publish_automation
```

### Why `mogplex_test_automation` vs `mogplex_trigger_automation`
- **`mogplex_test_automation`** runs the **saved draft** (without publishing it) so you can validate prompts, node transitions, and artifacts safely. It is a real billed execution and requires Full access. Its `isError` flag is set `true` if `!jobRunId`, `status === "failed"`, or `outcome === "suppressed"`.
- **`mogplex_trigger_automation`** runs the **published version** of an automation. For **Automations only** PATs, this only succeeds if the published flow's start node uses `event: "api"`.

---

## Flow Graph Building Blocks

- **12 Node Types:** `start`, `agent`, `action`, `condition`, `classify`, `parallel`, `join`, `delay`, `await_event`, `set_variable`, `transform`, `end`.
- **14 Start Trigger Events:** `mention`, `pr_opened`, `issue_opened`, `pr_comment`, `issue_comment`, `push`, `ci_failure`, `labeled`, `tag_push`, `dependabot_alert`, `schedule`, `webhook`, `slack_mention`, `api`.
- Always pull the exact schema from `mogplex_get_automation_schema` before constructing a graph rather than memorizing field names.

### Scheduling Rules
- **One-time scheduled task:** Set `scheduleRunAt` (ISO-8601 UTC timestamp) on the `start` node with `event: "schedule"`.
- **Recurring scheduled task:** Set `scheduleCron` (5-field cron expression) on the `start` node with `event: "schedule"`.
- See `examples.oneTimeTask` and `examples.scheduledTask` returned by `mogplex_get_automation_schema`.

### Agent Binding & Model Overrides
- Bind agent nodes to an owned agent UUID or a built-in `preset:<NAME>` ID returned by `mogplex_list_agents`.
- Do not override `modelId` unnecessarily — leave it unset to inherit the agent's default unless the user specifically asks for a different model.
- To update a single node's model or thinking effort on an existing automation without rewriting the whole graph, call `mogplex_set_automation_model` (`automationId`, `nodeId`, `modelId` or `null` to clear, optional `reasoningEffortOverride` in `none|minimal|low|medium|high|xhigh|null`, optional `publish: true`). Note that `modelId` is always required and overwrites the node's model override (resend the node's current `modelOverride` for effort-only updates, or `null` if it inherits the agent's model); omit `reasoningEffortOverride` to leave it untouched or pass `null` to clear the effort override.

---

## Multi-Node Handoffs & Structured Artifacts

- **Structured node handoffs:** When chaining agent nodes with conditional routing, instruct upstream agents to emit a `MOGPLEX_FLOW_HANDOFF` JSON decision block and downstream/review agents to inspect prior outputs via flow report tools (`listFlowReports` / `readFlowReport`).
- **Artifacts contract:**
  - Agents can write machine-readable JSON outputs to `.mogplex/artifacts/<name>.json` where `<name>` matches `[a-zA-Z0-9][a-zA-Z0-9_-]*` (no nested subdirectories, `.json` extension required, max 1 MiB).
  - Read them from MCP via:
    - `mogplex_get_automation_run_artifact` (`automationId`, `runId`, `path`) for automation runs
    - `mogplex_get_run_artifact` (`runId`, `path`) for one-off agent runs

## Cancelling & Deleting Safely

- Cancel a Flow run with `mogplex_cancel_automation_run` (`automationId`, `runId`), **not** `mogplex_cancel_run`.
- `mogplex_delete_automation` is permanent and returns `409 CONFLICT` if the automation has in-flight runs or is managed by an agent (`managedByAgentId != null`). Cancel in-flight runs first and confirm with the user before deleting.
