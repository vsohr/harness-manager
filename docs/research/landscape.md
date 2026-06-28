# Research: existing cross-harness config managers

Investigation date: 2026-06-27. Goal: decide whether to build `harness-manager`
fresh or fork an existing tool, given the target — a **local web app** managing
the full config surface across **Claude Code, Codex, and Hermes**.

## Candidates evaluated

### 1. tylergraydev/claude-code-tool-manager — closest GUI
- **Type:** Desktop GUI. Tauri 2 + Rust backend + Svelte 5 / SvelteKit + SQLite + Tailwind v4.
- **Surfaces:** MCP servers, commands, skills, sub-agents, hooks. Profiles (save/restore named enabled-sets). Per-project toggles. MCP testing (connect to a server and run its tools to validate).
- **Harnesses read+write:** Claude Code (`~/.claude.json`), OpenCode, Cursor (`~/.cursor/mcp.json`), Codex CLI (`~/.codex/config.toml`), Copilot CLI, Gemini CLI. Genuinely writes each native config — not Claude-only.
- **Maturity:** MIT, v3.10.0 (May 2026), ~395 commits, 2 open issues. Active.
- **Gaps for us:** It is a **Tauri desktop app in Rust** — wrong form factor (we want a local web app) and wrong backend language for TS-end-to-end. **No Hermes.** No instruction-file (`CLAUDE.md`/`AGENTS.md`) sync. No plugins/marketplace surface.

### 2. amtiYo/agents — closest sync engine
- **Type:** CLI. TypeScript (`@agents-dev/cli`, installed globally via npm). No UI.
- **Model:** single source of truth in `.agents/`. Pipeline: **Load → Resolve (expand `${PROJECT_ROOT}`/`${ENV_VAR}` placeholders) → Route (send each server to target harnesses) → Generate (render tool-specific formats) → Materialize (write configs atomically)**. `agents watch` auto-syncs on change; `agents doctor` validates/auto-fixes.
- **Surfaces:** MCP servers, skills, instruction files — together. Skills are **symlinked** (Cursor, Gemini, Claude, Windsurf, Junie) or **read directly** (Codex, Antigravity CLI, Copilot CLI, OpenCode) from `.agents/skills/`.
- **Instruction-file reconciliation (the trick we want):** keeps `AGENTS.md` canonical and **generates a minimal root `CLAUDE.md` wrapper containing `@AGENTS.md`**. One source, many consumers.
- **Harnesses:** Codex, Claude Code, Claude Desktop, Gemini, Cursor, Copilot (VS Code + CLI), Antigravity, Windsurf, OpenCode, Junie (11 total).
- **Gaps for us:** **CLI only** (no visual manager). **No Hermes.** No plugins/marketplace.

### 3. affaan-m/ECC — content pack, not a manager
- **Type:** Cross-harness *content distribution* framework — a curated bundle (agents, skills, rules, hooks, MCP configs) + multi-harness installer. Ships adapters/dirs for Claude, Codex, Cursor, Gemini, OpenCode, Zed, etc., plus a `docs/HERMES-SETUP.md`.
- **GUI:** `ecc_dashboard.py` is a **read-only Tkinter browser** — its only actions are Open Terminal / Open README / Refresh / theme. No install/toggle/sync. Confirmed by reading the source.
- **Gaps for us:** It is *content*, not a control plane. The dashboard browses; it does not manage. (Star counts quoted by search summaries — 200K+ — are clearly garbled; ignore.)

### 4. MCP-only managers
- **MediaPublishing/mcp-manager** — web GUI, enable/disable MCP servers in Claude + Cursor.
- **daveonkels/MCP-Toggle** — scripts to enable/disable MCP servers in Claude Code with config preservation.
- **Server Manager** — VS Code extension for MCP across clients.
- **Gap:** MCP only. No skills, plugins, agents, or instruction files.

## Verdict: build fresh, mine both

Neither leader fits the target shape (web app + full surface incl. plugins +
instruction-file sync + **Hermes**). Forking `claude-code-tool-manager` means
ripping out Tauri/Rust *and* bolting on a sync engine *and* adding Hermes —
more work than starting clean. `amtiYo/agents` has the right engine but is
headless and Claude/Codex-cluster only.

**Plan:**
- **Borrow from `amtiYo/agents`:** the path-mapping registry, source-of-truth + atomic-materialize pipeline, placeholder expansion, and the `AGENTS.md`→`CLAUDE.md` wrapper reconciliation. It is TS — directly studyable, possibly dependable-on.
- **Borrow from `claude-code-tool-manager`:** the UX model — profiles, per-scope toggles, MCP connection testing, diff-before-write.
- **Build net-new:** the **Hermes adapter** (YAML config, divergent skills dir, `SOUL.md`, richer MCP/toolset model) and the **plugins/marketplace** surface.

## Sources
- https://github.com/tylergraydev/claude-code-tool-manager
- https://github.com/amtiYo/agents
- https://github.com/affaan-m/ECC
- https://github.com/MediaPublishing/mcp-manager
- https://github.com/daveonkels/MCP-Toggle
- https://agentskills.io (SKILL.md open standard)
