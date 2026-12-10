# Error Codes, Rate Limits, Idempotency & SSE Recovery

## 1. Error Envelope & All 10 `MogplexApiErrorCode` Values

Every non-2xx JSON response follows:

```json
{
  "ok": false,
  "error": {
    "code": "RATE_LIMITED",
    "message": "Too many requests"
  }
}
```

| Code | Typical HTTP | Retryable? | Meaning & Recovery |
| --- | --- | --- | --- |
| `BAD_REQUEST` | `400` | No | Invalid JSON, missing required field, invalid UUID/path, or disallowed fields (e.g., `target`/`type` on repo env vars). |
| `UNAUTHORIZED` | `401` | No* | Missing, expired, or revoked Bearer token. Includes `WWW-Authenticate` header. Check apex URL (`mogplex.com`, not `www.`). |
| `FORBIDDEN` | `403` | No | Missing required token scope (`read` vs `write`). |
| `AUTOMATION_REQUIRED` | `403` | No | PAT is set to **Automations only** (or team policy restricts PATs to automations) and endpoint is outside the allowed set. Switch to a **Full access** key or OAuth 2.1. |
| `NOT_FOUND` | `404` | No | Resource does not exist or belongs to another user (all v1 resources are strictly user-scoped). |
| `CONFLICT` | `409` | Conditional | State conflict (e.g., deleting an automation with in-flight runs or managed by an agent). |
| `IDEMPOTENCY_CONFLICT` | `409` | No | `Idempotency-Key` was already used with a different request payload. Generate a new key for a genuinely different request. |
| `RATE_LIMITED` | `429` | **Yes** | Per-key request limit or per-user run-start limit reached. Honor `Retry-After` header with jittered backoff. |
| `INTERNAL_ERROR` | `500` | Cautiously | Unexpected server error; safe to retry idempotent `GET`s or `POST`s using the **same** `Idempotency-Key`. |
| `SERVICE_UNAVAILABLE` | `503` | **Yes** | Temporary upstream/runtime unavailability; honor `Retry-After` if present and retry with backoff. |

---

## 2. Rate Limits

| Limit | Threshold | Scope |
| --- | --- | --- |
| PAT API requests | **60 requests / 60 seconds** | Per API key (`Retry-After: 60`) |
| One-off run starts (`POST /runs`) | **10 / minute**, **30 / hour**, **150 / day** | Per user |
| Agent webhook ingress (`/api/webhooks/agents/{hookId}`) | **60 accepted runs / minute** | Per webhook endpoint (duplicates excluded) |

---

## 3. Idempotency Guidelines

- Required header `Idempotency-Key` (1–200 chars) on `POST /runs`, `POST /automations/{id}/trigger`, and `POST /automations/{id}/test`.
- Derive deterministic keys from your caller's domain ID (e.g., `ci-${workflowRunId}-${attempt}` or `pr-${prNumber}-${headSha}`) so retries after network errors or `429`/`503` replay the original run (`replayed: true`) instead of launching duplicates.
- Never reuse the same key with a different prompt, repo, or input object (`409 IDEMPOTENCY_CONFLICT`).

---

## 4. Resumable SSE Streaming (`GET /runs/{runId}/events/stream`)

- Single connections have a server `maxDuration` of **800 seconds**.
- Track the `id:` field of each received SSE event.
- If the stream closes before a terminal event (`finished`, `failed`, `cancelled`), check `GET /runs/{runId}`; if still `pending`, `streaming`, or `awaiting_input`, reconnect to `GET /runs/{runId}/events/stream` passing `Last-Event-ID: <lastEventId>`.
- On `429` or `503`, wait for `Retry-After` (or exponential backoff) before reconnecting.
