# harness-manager

A **local web app** to view, manage, and sync the full agent-config surface —
skills, MCP servers, plugins/marketplaces, agents, hooks, commands, and
instruction files — across three AI coding harnesses:

- **Claude Code**
- **Codex**
- **Hermes**

## The problem

Each harness keeps its config in a different place, in a different format, under
a different convention. Today they drift: MCP servers defined in one are missing
from another, skills are unified across Claude + Codex but divergent in Hermes,
and instruction files (`CLAUDE.md` / `AGENTS.md` / `SOUL.md`) are maintained by
hand. There is no single pane of glass to *see* what is installed where, *toggle*
it, or *sync* it.

## Why not an existing tool

The closest existing tools each cover part of this, but none cover it all — and
**none support Hermes**:

| Tool | What it is | Gap for us |
|------|-----------|------------|
| [tylergraydev/claude-code-tool-manager](https://github.com/tylergraydev/claude-code-tool-manager) | Tauri desktop GUI; manages MCP/skills/agents/commands/hooks; profiles; per-project toggles; writes Claude, Codex, Cursor, OpenCode, Copilot, Gemini configs | Desktop (not web); no Hermes; no instruction-file sync; no plugins/marketplace |
| [amtiYo/agents](https://github.com/amtiYo/agents) | TS CLI; source-of-truth sync of MCP + skills + `AGENTS.md`/`CLAUDE.md` across 11 harnesses | CLI only (no UI); no Hermes; no plugins/marketplace |
| [affaan-m/ECC](https://github.com/affaan-m/ECC) | Curated cross-harness *content pack* + installer; read-only Tkinter browser | Not a manager (browse only); content, not a control plane |
| MCP-only GUIs (mcp-manager, MCP-Toggle, Server Manager) | Toggle MCP servers | MCP only; no skills/plugins/instructions |

**Decision: build fresh, mine both.** Borrow the sync engine model from
`amtiYo/agents` and the UX model (profiles, toggles, MCP test) from
`claude-code-tool-manager`. The net-new engineering is the **Hermes adapter** and
the **plugins/marketplace surface**.

See [`docs/research/landscape.md`](docs/research/landscape.md) for the full
investigation.

## Status

**Pre-implementation — design only.** This repo currently holds research and
architecture. Nothing is built yet.

- [`docs/research/landscape.md`](docs/research/landscape.md) — existing-tools survey + fork-vs-build verdict
- [`docs/research/harness-layout.md`](docs/research/harness-layout.md) — ground-truth config map of Claude / Codex / Hermes
- [`docs/architecture.md`](docs/architecture.md) — proposed local-web-app architecture
- [`PROGRESS.md`](PROGRESS.md) — session memory / decisions / next steps
- [`FINDINGS.md`](FINDINGS.md) — non-obvious discoveries

## Scope

| Surface | Manage | Sync across harnesses |
|---------|--------|------------------------|
| Skills | ✅ | ✅ |
| MCP servers | ✅ | ✅ |
| Plugins / marketplaces | ✅ | ✅ (where supported) |
| Agents / sub-agents | ✅ | ✅ |
| Hooks | ✅ | ✅ |
| Commands | ✅ | ✅ |
| Instruction files (`CLAUDE.md` / `AGENTS.md` / `SOUL.md`) | ✅ | ✅ (wrapper/reconcile model) |
