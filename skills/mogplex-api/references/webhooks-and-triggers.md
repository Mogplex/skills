# API Triggers & Signed Flow / Agent Webhooks

Mogplex supports three ways for external systems to trigger work over HTTP:
1. **API-triggered Flow automations** (`POST /api/v1/mogplex/automations/{automationId}/trigger` — Bearer PAT)
2. **Signed Flow webhooks** (`POST /api/webhooks/flows/{id}` — HMAC-SHA256)
3. **Signed Agent webhooks** (`POST /api/webhooks/agents/{hookId}` — timestamped HMAC-SHA256)

---

## 1. API-Triggered Flow Automations

Configure the Flow's `start` node with `event: "api"` and an optional typed **Inputs (JSON)** schema (max 32 fields, max 512 KB payload). Issue an **Automations only** PAT with `write` (and `read` to follow runs/artifacts) scope.

```ts
const res = await fetch(
  `https://mogplex.com/api/v1/mogplex/automations/${automationId}/trigger`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.MOGPLEX_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `release-${releaseId}`,
    },
    body: JSON.stringify({
      repoId,
      input: { release_tag: "v2.4.0", dry_run: false },
    }),
  },
);

const body = await res.json();
if (!body.ok) {
  throw new Error(`${body.error.code}: ${body.error.message}`);
}
const { jobRunId, status, replayed } = body.data.run;
```

- Follow progress: `GET /api/v1/mogplex/automations/{automationId}/runs/{jobRunId}`
- Read JSON artifact: `GET /api/v1/mogplex/automations/{automationId}/runs/{jobRunId}/artifact?path=.mogplex/artifacts/<name>.json`

---

## 2. Flow Signed Webhooks (`POST /api/webhooks/flows/{id}`)

- **URL:** `https://mogplex.com/api/webhooks/flows/{id}`
- **Secret prefix:** `whsec_...`
- **Max body:** 1 MB JSON object (exposed to workflow as `metadata.webhook`).
- **Required headers:**
  - `x-mogplex-delivery`: unique delivery ID (1–200 chars, deduplicated per flow)
  - `x-mogplex-signature`: `sha256=<hex HMAC-SHA256(secret, rawBody)>`
- **Status codes:** `202` queued, `200` accepted without new run (e.g., duplicate delivery), `400`, `401`, `404`, `413`.

```ts
import crypto from "node:crypto";

const rawBody = JSON.stringify({ event: "incident.opened", id: "inc_42" });
const deliveryId = crypto.randomUUID();
const sig = crypto
  .createHmac("sha256", process.env.MOGPLEX_FLOW_WEBHOOK_SECRET!)
  .update(rawBody)
  .digest("hex");

await fetch(`https://mogplex.com/api/webhooks/flows/${flowId}`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-mogplex-delivery": deliveryId,
    "x-mogplex-signature": `sha256=${sig}`,
  },
  body: rawBody,
});
```

---

## 3. Agent Signed Webhooks (`POST /api/webhooks/agents/{hookId}`)

Agent webhooks use a **stricter timestamped signature** to prevent replay attacks:

- **URL:** `https://mogplex.com/api/webhooks/agents/{hookId}` (`hookId` is a 32-char base64url random ID, not the agent UUID)
- **Secret prefix:** `whsec_...`
- **Max body:** 1 MB JSON object or empty body (`{}`). Passed to the agent as untrusted data.
- **Required headers:**
  - `X-Mogplex-Timestamp`: Unix timestamp in seconds (`^\d{1,12}$`; rejected if > ±300s clock skew)
  - `X-Mogplex-Delivery`: 1–200 printable ASCII chars **excluding `.`**
  - `X-Mogplex-Signature`: `sha256=<hex HMAC-SHA256(secret, "${timestamp}.${deliveryId}.${rawBody}")>`
- **Rate limit:** 60 accepted runs / minute per endpoint (duplicate deliveries do not count; returns `429` with `Retry-After`).
- **Responses:**
  - `202` `{ "runId": "..." }` (new run started)
  - `200` `{ "runId": "...", "duplicate": true }` (idempotent duplicate delivery)
  - `400` bad headers/body · `401` invalid signature or stale timestamp · `404` unknown hook · `409` agent disabled, missing instructions, or pending publish · `413` body > 1 MB · `429` rate limited

```ts
import crypto from "node:crypto";

const rawBody = JSON.stringify({ alert: "high-error-rate", service: "api" });
const timestamp = String(Math.floor(Date.now() / 1000));
const deliveryId = crypto.randomUUID(); // contains no '.'
const payloadToSign = `${timestamp}.${deliveryId}.${rawBody}`;
const sig = crypto
  .createHmac("sha256", process.env.MOGPLEX_AGENT_WEBHOOK_SECRET!)
  .update(payloadToSign)
  .digest("hex");

const res = await fetch(`https://mogplex.com/api/webhooks/agents/${hookId}`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Mogplex-Timestamp": timestamp,
    "X-Mogplex-Delivery": deliveryId,
    "X-Mogplex-Signature": `sha256=${sig}`,
  },
  body: rawBody,
});
```

**Do not mix the two webhook formats:** Flow webhooks sign `rawBody` only; Agent webhooks sign `${timestamp}.${deliveryId}.${rawBody}` and require `X-Mogplex-Timestamp`.
