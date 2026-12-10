# Mogplex MCP — Client Installation, Auth & Troubleshooting

Endpoint: `https://mogplex.com/api/v1/mogplex/mcp`
Protocol: Streamable HTTP (`2025-11-25`, stateless JSON-RPC 2.0 over `POST`)

---

## 1. Client Setup

### Claude Code
```bash
claude mcp add --transport http --scope user mogplex \
  https://mogplex.com/api/v1/mogplex/mcp
```
Then run `/mcp` inside Claude Code, select `mogplex`, and complete the browser OAuth flow.

### Codex
```bash
codex mcp add mogplex \
  --url https://mogplex.com/api/v1/mogplex/mcp \
  --oauth-resource https://mogplex.com/api/v1/mogplex/mcp
codex mcp login mogplex
```
Or in `~/.codex/config.toml`:
```toml
[mcp_servers.mogplex]
url = "https://mogplex.com/api/v1/mogplex/mcp"
oauth_resource = "https://mogplex.com/api/v1/mogplex/mcp"
```

### Cursor
Add to `~/.cursor/mcp.json` (or `.cursor/mcp.json`):
```json
{
  "mcpServers": {
    "mogplex": {
      "url": "https://mogplex.com/api/v1/mogplex/mcp"
    }
  }
}
```
Then click **Needs login** in Cursor's MCP settings to complete OAuth.

### OpenCode
Add to `opencode.json`:
```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "mogplex": {
      "type": "remote",
      "url": "https://mogplex.com/api/v1/mogplex/mcp",
      "enabled": true
    }
  }
}
```
Then run `opencode mcp auth mogplex`.

### Personal Access Token (PAT) Fallback
For clients or headless environments without OAuth 2.1 support, issue a PAT (`mog_...`) in **Settings → Mogplex Keys** (`https://mogplex.com/settings/mogplex-keys`) and pass it as a bearer header:

```json
{
  "mcpServers": {
    "mogplex": {
      "url": "https://mogplex.com/api/v1/mogplex/mcp",
      "headers": {
        "Authorization": "Bearer mog_YOUR_TOKEN"
      }
    }
  }
}
```

Never commit PATs into version control. Prefer environment-variable substitution where your MCP client supports it.

---

## 2. OAuth 2.1 Discovery & Security Model

- **Unauthenticated `POST`** returns HTTP `401` with JSON-RPC `-32001` and RFC 9728 header:
  `WWW-Authenticate: Bearer resource_metadata="https://mogplex.com/.well-known/oauth-protected-resource/api/v1/mogplex/mcp"`
- **Protected Resource Metadata:** `https://mogplex.com/.well-known/oauth-protected-resource/api/v1/mogplex/mcp`
  - `resource`: `"https://mogplex.com/api/v1/mogplex/mcp"`
  - `authorization_servers`: `["https://mogplex.com"]`
  - `scopes_supported`: `["read", "write"]`
- **Authorization Server Metadata:** `https://mogplex.com/.well-known/oauth-authorization-server` (Authorization Code + PKCE, Refresh Token, Dynamic Client Registration).
- **Rate Limits:**
  - PAT requests: 60 requests / 60 seconds per key (`-32002`, HTTP `429`, `Retry-After: 60`).
  - One-off run starts (`mogplex_start_agent_run`): 10/min, 30/hr, 150/day per user.

---

## 3. JSON-RPC Error Codes

| Code | HTTP | Cause |
| --- | --- | --- |
| `-32700` | `400` | Invalid JSON body |
| `-32600` | `200` | Invalid JSON-RPC request or empty batch |
| `-32601` | `200` | Unknown JSON-RPC method (e.g., `resources/list`, `prompts/list`) |
| `-32602` | `200` | Invalid `tools/call` params, schema validation error, or unknown tool name |
| `-32603` | `200` | Unexpected internal error |
| `-32001` | `401` | Missing or invalid OAuth token / PAT |
| `-32002` | `429` | PAT rate limit exceeded (`Retry-After: 60`) |
| `-32003` | `403` | Forbidden browser `Origin` header |

---

## 4. Direct Connectivity Smoke Test (PAT)

```bash
curl -sS https://mogplex.com/api/v1/mogplex/mcp \
  -H "Authorization: Bearer $MOGPLEX_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"smoke-test","version":"1.0.0"}}}'
```

## 5. Troubleshooting

| Symptom | Fix |
| --- | --- |
| `401` / `-32001` after URL typo | Confirm exact apex URL `https://mogplex.com/api/v1/mogplex/mcp` (no `www.`, which strips `Authorization` on `308`). |
| `405 Method Not Allowed` | Client sent `GET` expecting legacy SSE transport. Configure Streamable HTTP (`POST`). |
| `403 AUTOMATION_REQUIRED` | Using an **Automations only** PAT (or team enforces `Automations only` for PATs). Switch to OAuth 2.1 or a **Full access** key. |
| `-32602` on `mogplex_set_env_var` | Remove legacy `target` / `type` fields; only `repoId`, `key`, and `value` are valid. |
| OAuth session stale | Re-authenticate: Claude Code `/mcp`, Codex `codex mcp login mogplex`, OpenCode `opencode mcp auth mogplex`, Cursor MCP settings reconnect. |
| `404 NOT_FOUND` on valid-looking ID | Resources are strictly user-scoped; confirm the authenticated account owns the repo/run/automation. |
