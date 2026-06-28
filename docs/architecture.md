# Proposed architecture

> ⚠️ **SUPERSEDED PENDING REVISION.** This proposal went through a 4-reviewer
> adversarial gate (2026-06-27). Consensus: do **not** build the sync engine from
> scratch or fork the Rust app — extend the `amtiYo/agents` model + Hermes adapter;
> make **v1 read-only**; narrow scope to the 2 surfaces that actually drift (MCP +
> Hermes skills); model identity not presence; run an afternoon spike first. See
> `PROGRESS.md` and `FINDINGS.md`. Sections below are kept for history but will be
> rewritten after the direction decision. Factual corrections applied inline.

Status: **proposal, under revision after review.** Captures the original design;
the registry/adapter skeleton survives but the write path, scope, and build-fresh
decision are being reworked.

## Decisions locked

| Decision | Choice | Source |
|----------|--------|--------|
| Form factor | **Local web app** (server + browser UI) | user |
| Language | **TypeScript end-to-end** | follows from web-app + reuse of `amtiYo/agents` |
| Surfaces | Skills, MCP, plugins/marketplaces, agents, hooks, commands, instruction files | user |
| Harnesses | Claude Code, Codex, **Hermes** | user |
| Base | Build fresh; mine `amtiYo/agents` (engine) + `claude-code-tool-manager` (UX) | [landscape](research/landscape.md) |

## Shape

```
┌─────────────────────────────────────────────┐
│  Browser UI (React or Svelte)                │  ← profiles, toggles, diff view, MCP test
│  - unified inventory across harnesses        │
│  - per-surface + per-harness toggle/sync     │
└───────────────┬─────────────────────────────┘
                │ HTTP (localhost only)
┌───────────────▼─────────────────────────────┐
│  Local server (Node/TS)                      │
│  ┌──────────────┐   ┌──────────────────────┐ │
│  │ Registry      │   │ Adapters             │ │
│  │ (normalized   │◄─►│  - ClaudeAdapter     │ │
│  │  internal     │   │  - CodexAdapter      │ │
│  │  model)       │   │  - HermesAdapter ★   │ │
│  └──────────────┘   └──────────────────────┘ │
│   Load → Resolve → Route → Generate → Materialize (atomic)
└───────────────┬─────────────────────────────┘
                │ filesystem (read/write, structure only — never secrets)
        ~/.claude.json · ~/.codex/config.toml · ~/.hermes/config.yaml
        ~/.claude/skills · ~/.codex/skills · ~/.hermes/skills
        canonical: /home/v/git/claude-configs/
```
★ = net-new, the main engineering.

## Core model

**One normalized representation per surface**, plus an adapter per harness that
translates to/from that harness's native format and location (see
[harness-layout](research/harness-layout.md)).

```ts
type Harness = 'claude' | 'codex' | 'hermes';
type SurfaceKind = 'skill' | 'mcp' | 'plugin' | 'agent' | 'hook' | 'command' | 'instructions';

interface Adapter {
  harness: Harness;
  read(kind: SurfaceKind): Promise<SurfaceItem[]>;   // parse native config → normalized
  write(kind: SurfaceKind, items: SurfaceItem[]): Promise<Diff>; // normalized → native, atomic
  capabilities(): Set<SurfaceKind>; // e.g. Hermes lacks 'plugin'; Codex lacks 'command'
}
```

Operations the UI exposes:
- **Inventory** — read every adapter, show a unified table (item × harness presence).
- **Toggle** — enable/disable an item in one harness in place.
- **Sync** — push an item (or a whole surface) from a source to selected targets.
- **Diff-before-write** — always preview the native-file change before applying.
- **Profiles** — named enabled-sets (borrowed from `claude-code-tool-manager`).
- **MCP test** — connect to an MCP server and list/run a tool to validate.

## Adapter notes (from ground truth)

- **ClaudeAdapter** — JSON (`~/.claude.json` `mcpServers`/`projects`); skills + instructions are symlinks into canonical; richest **plugins** model (`~/.claude/plugins/`).
- **CodexAdapter** — TOML (`config.toml`): `[mcp_servers.*]`, `[[hooks.*]]` + `[hooks.state]`, `[marketplaces.*]`; skills symlinked to canonical; instructions = `AGENTS.md`.
- **HermesAdapter ★** — YAML (`config.yaml`): MCP in a **single** location (`mcp_servers:`) enabled via `toolsets:` bundles + `inherit_mcp_toolsets`/`disabled_toolsets`, gated by `mcp_reload_confirm` under a live gateway; **own disjoint `~/.hermes/skills/`** (0 overlap with canonical); hooks in config + `hooks/` dir; instructions = `SOUL.md`; no plugin concept; ~40-section hand-edited file with comments → comment-preserving edits required. Budget the most effort here (toolset-inheritance + live reload, *not* a second MCP location).

## Instruction-file reconciliation

Do **not** copy `CLAUDE.md`/`AGENTS.md`/`SOUL.md` blindly. Follow the
`amtiYo/agents` pattern: pick one canonical source and have the others reference
or wrap it (e.g. Claude's `CLAUDE.md` already symlinks to the canonical
`claude-configs/CLAUDE.md`). Hermes `SOUL.md` is a persona file with a different
purpose — reconcile carefully, likely keep separate with an explicit mapping.

## Hard constraints

- **Localhost-only** server; no remote exposure.
- **Never** read, echo, log, or commit secrets — `~/.hermes/.env`,
  `~/.hermes/secrets/`, `~/.hermes/credentials/`, `~/.codex/auth.json`,
  `oauthAccount` in `~/.claude.json`. Operate on structure only.
- **Surgical, format-preserving writes** (never full-file serialize): edit only the
  owned subtree, preserve all unmodeled keys/comments/order verbatim, behind an
  mtime+hash compare-and-swap and a per-file backup. Note `~/.claude.json` has **no**
  `.bak` and is live-rewritten — create one. Mark machine-owned regions
  (`[hooks.state]`, `[projects]`, claude.json caches) as preserve-verbatim no-go.
- **Liveness guard:** detect running harnesses (pidfiles/lockfiles/mtime churn);
  default to read-only, gate writes, and route Hermes reloads through `mcp_reload_confirm`.
- Paths are **configuration**, not hard-coded (machine-specific today).

## Open questions (for the design review)

1. **Source-of-truth vs live-manage:** materialize from a canonical store (like
   `amtiYo/agents`) or edit each harness in place, or both modes?
2. **UI framework:** React vs Svelte (Svelte reuses `claude-code-tool-manager`
   components; React is more familiar to most). 
3. **Hermes skills:** reconcile into the canonical tree, or keep separate with a
   mapping/overlay view?
4. **Plugins across harnesses:** Claude and Codex have marketplaces, Hermes does
   not — what does "sync a plugin to Hermes" even mean? Likely N/A; surface the
   capability gap instead of faking it.
5. **Scope of v1:** read-only unified inventory first (low risk), then toggles,
   then sync? Recommended phasing.

## Next steps

Per the staged pipeline, this proposal needs an **independent design review**
before writing an implementation plan. See [`PROGRESS.md`](../PROGRESS.md).
