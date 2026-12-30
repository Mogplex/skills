---
name: mogplex-api
description: Build integrations against the Mogplex v1 HTTP REST API (`https://mogplex.com/api/v1/mogplex`), Port.io `_ai_skill` endpoints, SSE run event streams, `.mogplex/artifacts/` downloads, API-triggered Flow automations, and signed Flow & Agent webhooks (`/api/webhooks/flows/{id}` and `/api/webhooks/agents/{hookId}`). Use whenever an agent or developer writes code, scripts, curl requests, CI jobs, or webhook handlers calling Mogplex HTTP endpoints.
license: MIT
metadata:
  author: Mogplex
  version: "2.0.0"
---

# Mogplex HTTP API

The Mogplex v1 REST API is served at:

```text
https://mogplex.com/api/v1/mogplex
```

**Critical baseline rules:**
- **Always use the exact apex domain `https://mogplex.com`** — never `www.mogplex.com` (redirects `308` to apex, causing HTTP clients to drop the `Authorization` header), `app.mogplex.com`, or `api.mogplex.com`.
- **No public npm/PyPI SDK exists.** Use standard `fetch` / HTTP clients with typed request/response helpers.
- **No OpenAPI spec is published.** Rely on this skill and `https://docs.mogplex.com/reference/api` (also fetchable as raw Markdown at `https://docs.mogplex.com/reference/api.md`).

## Authentication, Scopes & Key Access

Send `Authorization: Bearer mog_...` on every `/api/v1/mogplex/*` request (there is no `X-API-Key` header). Create **Personal Access Tokens** (`mog_...`) in **Settings → Mogplex Keys** (`https://mogplex.com/settings/mogplex-keys`). (OAuth 2.1 bearer tokens are issued for the hosted MCP server at `/api/v1/mogplex/mcp` and bound to that MCP resource audience.)

- **Scopes:** `read` and `write`.
- **Key access boundary:**
  - `Full access` PATs can call all endpoints permitted by their scopes (unless a team enforces `Automations only` on its resources).
  - `Automations only` PATs are restricted to read routes, run cancellation (`POST /runs/{runId}/cancel`, `POST /automations/{id}/runs/{runId}/cancel`), and `POST /automations/{id}/trigger` (only when the flow's start node has `event: "api"`). All other write routes fail with `403 AUTOMATION_REQUIRED`.
  - **Best practice for CI and external callers:** Use an `Automations only` key whenever the caller only needs to trigger an API-started automation and read its run/artifacts.

## Request & Response Contract

- **Success envelope:** `{ "ok": true, "data": T }`
- **Error envelope:** `{ "ok": false, "error": { "code": "<MogplexApiErrorCode>", "message": "..." } }`
- **Mandatory `Idempotency-Key` header (1–200 chars)** on:
  - `POST /runs`
  - `POST /automations/{automationId}/trigger`
  - `POST /automations/{automationId}/test`
  Reuse the same key when retrying after timeouts or `429`/`503`. Reusing a key with different parameters returns `409 IDEMPOTENCY_CONFLICT`.
- **Rate limits:**
  - PAT requests: **60 requests / 60 seconds** per key (`429 RATE_LIMITED` + `Retry-After: 60`).
  - Run starts (`POST /runs`): **10/min**, **30/hr**, **150/day** per user.

## Common Integration Patterns

### 1. Start a Run & Stream Events Over SSE
```bash
# Start a one-off run (202 Accepted)
curl -sS -X POST https://mogplex.com/api/v1/mogplex/runs \
  -H "Authorization: Bearer $MOGPLEX_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: ci-run-12345" \
  -d '{
    "repoId": "<repo-uuid>",
    "prompt": "Fix the failing auth test and explain the root cause",
    "harness": "codex",
    "mode": "AUTO",
    "delivery": "branch",
    "createBranch": true
  }'

# Stream live events (supports Last-Event-ID for resume; max 800s per connection)
curl -N https://mogplex.com/api/v1/mogplex/runs/<runId>/events/stream \
  -H "Authorization: Bearer $MOGPLEX_API_KEY" \
  -H "Accept: text/event-stream"
```
- SSE emits `: connected`, `event: run`, then `id: <eventId>` / `event: <type>` / `data: <JSON>` until a terminal event (`finished`, `failed`, `cancelled`).
- Poll fallback: `GET /runs/{runId}` and `GET /runs/{runId}/events?limit=100` (oldest-first, redacted).
- Statuses: `pending`, `streaming`, `awaiting_input`, `success`, `failed`, `cancelled`.
- Thinking effort: pass optional `"reasoningEffort": "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | null` on `POST /runs` (inherits agent default → account default → `"medium"` on thinking-capable models; inspect `GET /models` → `reasoning: { supported, efforts, defaultEffort }`).

### 2. Read Structured Artifacts (`.mogplex/artifacts/<name>.json`)
- One-off run artifact: `GET /runs/{runId}/artifact?path=.mogplex/artifacts/<name>.json`
- Automation run artifact: `GET /automations/{automationId}/runs/{runId}/artifact?path=.mogplex/artifacts/<name>.json`
- `<name>` must match `[a-zA-Z0-9][a-zA-Z0-9_-]*` (no nested directories, max 1 MiB, `Cache-Control: private, no-store`).

### 3. Manage Skills (Port.io `_ai_skill`-Aligned)
- `GET /skills?q=&repoId=&limit=` lists catalog summaries (`id`, `slug`, `name`, `description`, `files` keys, `license`, `compatibility`, `allowedTools`, `metadata`, `exposeThroughAgents`, `exposeThroughMcp`, `teamId`, `tags`, `source`, `filePath?`) filtered by `exposeThroughMcp: true`.
- `GET /skills/{slug}?repoId=` returns full `instructions` (plus backward-compatible `content` alias) and the full `files` map (`Record<string, string>`).
- `POST /skills` creates a global, team (`teamId`), or project (`repoId`) skill accepting `instructions` (or `content`) plus optional `files`, `license`, `compatibility`, `allowedTools`, `metadata`, `exposeThroughAgents`, `exposeThroughMcp`, `tags`, `type`, `model`.
- `PUT` / `DELETE /skills/{slugOrId}` accept **either a DB UUID or a catalog `slug`**. Checked-in `repo_file` skills (`.agents/skills/` or `.claude/skills/`) are read-only and return `400 BAD_REQUEST` on writes/deletes.

### 4. Trigger an API-Started Automation
```bash
curl -sS -X POST https://mogplex.com/api/v1/mogplex/automations/<automationId>/trigger \
  -H "Authorization: Bearer $MOGPLEX_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: deploy-2026-12-10-001" \
  -d '{"repoId": "<repo-uuid>", "input": {"environment": "staging"}}'
```
Returns `202` with `{ "ok": true, "data": { "run": { "jobRunId", "status", "outcome", "replayed", "started", "reason", "runtime", ... } } }`.

### 5. Signed Webhooks (Two Distinct Formats!)
Mogplex exposes two HMAC-SHA256 webhook ingress surfaces (`whsec_...` secrets, max body 1 MB) with **different signing formulas**:
- **Flow webhook (`POST https://mogplex.com/api/webhooks/flows/{id}`):**
  - Headers: `x-mogplex-delivery` + `x-mogplex-signature: sha256=<HMAC-SHA256(secret, rawBody)>`
- **Agent webhook (`POST https://mogplex.com/api/webhooks/agents/{hookId}`):**
  - Headers: `X-Mogplex-Timestamp` (Unix seconds, ±300s max skew) + `X-Mogplex-Delivery` (no `.` allowed) + `X-Mogplex-Signature: sha256=<HMAC-SHA256(secret, "${timestamp}.${deliveryId}.${rawBody}")>`

## Security Guardrails

- Never hardcode or log PATs (`mog_...`), OAuth tokens, or webhook secrets (`whsec_...`).
- Treat `GET /mcp/servers` responses as sensitive — they include decrypted auth headers and env values for syncing into the CLI.
- `POST /repos/{repoId}/env-vars` manages **Mogplex sandbox settings** (`{ key, value }`) — do not send `target` or `type` (returns `400 BAD_REQUEST`).

## Detailed References

Load these files on demand for full route specs, webhook code, and error handling:
- [Complete v1 Endpoint Reference (All 58+ Routes)](references/endpoints.md)
- [API Triggers & Signed Flow / Agent Webhooks](references/webhooks-and-triggers.md)
- [Error Codes, Rate Limits, Idempotency & SSE Recovery](references/errors-and-limits.md)
