# Mogplex Agent Skills

Official [Agent Skills](https://agentskills.io) for teaching AI coding agents (Claude Code, Codex, Cursor, OpenCode, Gemini CLI, and other skill-aware hosts) how to work with the **Mogplex CLI**, **Mogplex MCP server**, and **Mogplex HTTP API**.

## Skills

| Skill | What it teaches your agent |
| --- | --- |
| [`mogplex-cli`](./skills/mogplex-cli/SKILL.md) | Operate the Mogplex CLI headlessly (`mogplex -p`, `mogplex exec`, `--skill`, cloud subcommands `repos`, `run`, `runs`, `sandboxes`, `skills`, `wire`, exit codes, auth, permissions), manage local & cloud-synced skills, and guide users through the interactive cockpit and slash commands. |
| [`mogplex-mcp`](./skills/mogplex-mcp/SKILL.md) | Connect to and operate the hosted Mogplex MCP server (`https://mogplex.com/api/v1/mogplex/mcp`) across all 64 tools, including safe automation draft → validate → test → publish workflows, Port.io `_ai_skill`-aligned skill management, failure diagnostics, one-off runs, sandboxes, project settings, connections, team, and billing. |
| [`mogplex-api`](./skills/mogplex-api/SKILL.md) | Build integrations against all 58+ routes of the Mogplex v1 HTTP REST API (`https://mogplex.com/api/v1/mogplex`), Port.io `_ai_skill` endpoints, SSE run event streams, `.mogplex/artifacts/` downloads, API triggers, and signed Flow & Agent webhooks. |

Each skill follows the Agent Skills progressive-disclosure layout: a focused `SKILL.md` entry point backed by detailed `references/` documents loaded only when needed.

## Install

### Skills CLI (`npx skills`)

Works across Claude Code, Codex, Cursor, OpenCode, and other Agent Skills-compatible hosts:

```bash
# Install all Mogplex skills
npx skills add Mogplex/skills

# Or install a single skill
npx skills add Mogplex/skills --skill mogplex-cli
npx skills add Mogplex/skills --skill mogplex-mcp
npx skills add Mogplex/skills --skill mogplex-api
```

### Claude Code Plugin Marketplace

Inside Claude Code:

```text
/plugin marketplace add Mogplex/skills
/plugin install mogplex@mogplex-skills
```

Or install an individual plugin: `mogplex-cli@mogplex-skills`, `mogplex-mcp@mogplex-skills`, or `mogplex-api@mogplex-skills`.

### Direct Download (Claude Code / Agent SDK / Custom Hosts)

Each skill is plain Markdown with YAML frontmatter. You can clone this repository or copy any directory under `skills/` into `.agents/skills/` or `~/.claude/skills/`:

```bash
git clone https://github.com/Mogplex/skills.git /tmp/mogplex-skills
cp -R /tmp/mogplex-skills/skills/* ~/.claude/skills/
```

## Security & Trust

- These skills contain Markdown instructions and reference documentation only — no executable scripts or binaries are bundled in `skills/`.
- All three skills enforce explicit auth boundaries: agents are instructed never to read or edit `~/.mogplex/auth.json`, never to echo API keys (`mog_...`) or webhook secrets (`whsec_...`), and to confirm before destructive or account-wide mutations.
- Audit `SKILL.md` files before installing them into any agent with shell or tool execution privileges.

## Documentation & Support

- **Docs**: [docs.mogplex.com](https://docs.mogplex.com) ([Official Agent Skills](https://docs.mogplex.com/extend/skills) · [CLI](https://docs.mogplex.com/cli) · [MCP](https://docs.mogplex.com/mcp) · [API Reference](https://docs.mogplex.com/reference/api))
- **Support**: [support@mogplex.com](mailto:support@mogplex.com)

## License

The skill definitions and documentation in this repository are licensed under the [MIT License](./LICENSE).
