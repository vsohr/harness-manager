# Ground-truth harness layout

Where each harness actually stores each config surface on this machine, captured
2026-06-27 and **re-verified against the live machine after design review**
(structure only — no secret values read). This is the reference the adapter layer
is built against.

> ⚠️ Paths and the canonical skills repo (`/home/v/git/claude-configs/`) are
> machine-specific. The adapter layer must take these as configuration, not
> hard-code them. Re-verify on any other host.

## Summary matrix

| Surface | Claude Code | Codex | Hermes |
|---------|-------------|-------|--------|
| Config format | **JSON** | **TOML** | **YAML** |
| Main config file | `~/.claude.json` (live-rewritten; **no `.bak`**) | `~/.codex/config.toml` (has `.bak`) | `~/.hermes/config.yaml` (has `.bak`; self-migrates via `_config_version`) |
| MCP servers | `mcpServers` key in `~/.claude.json` (global) + per-`projects` entries | `[mcp_servers.<name>]` tables | **single location** `mcp_servers:` (top-level); enabled via `toolsets:` bundles + `inherit_mcp_toolsets`/`disabled_toolsets` |
| Skills | `~/.claude/skills` → symlink to canonical | `~/.codex/skills` → symlink to **same** canonical | `~/.hermes/skills/` — own real dir, **disjoint set (0 overlap)** |
| Agents | `~/.claude/agents/` — **absent on this host** | (no first-class agent surface) | `agent:` config + `~/.hermes/hermes-agent/` |
| Hooks | `~/.claude/settings.json` | `[[hooks.*]]` definition tables + `[hooks.state]` (machine-owned) | `hooks:` in `config.yaml` + `~/.hermes/hooks/` |
| Commands | `~/.claude/commands/` — **absent on this host** | — | — |
| Plugins / marketplaces | `~/.claude/plugins/` (`known_marketplaces.json`, `marketplaces/`, `plugin-catalog-cache.json`, `blocklist.json`); no `enabledPlugins` key | `[marketplaces.<name>]` (local) in `config.toml` | none (no plugin concept) |
| Instruction file | `~/.claude/CLAUDE.md` → symlink to canonical | `~/AGENTS.md` → symlink to **same** canonical `CLAUDE.md` (one inode) | `~/.hermes/SOUL.md` (separate, 537 B) |
| Settings | `~/.claude/settings.json` → symlink to canonical | `[features]`, `[tui]` in `config.toml` | ~40+ sections in `config.yaml` |

Canonical shared tree: **`/home/v/git/claude-configs/`** (repo `vsohr/claude-configs`)
holds `skills/`, `settings.json`, `CLAUDE.md`. Claude and Codex symlink into it —
their skills **and** instruction files are physically the same files.

## Per-harness detail

### Claude Code (`~/.claude`, `~/.claude.json`)
- **MCP:** `~/.claude.json` → global `mcpServers` (currently `cloudflare-api`) + per-project blocks under `projects` (which also carry `enabledMcpjsonServers`/`disabledMcpjsonServers` — a real project-scoped toggle surface). Auth state: `claudeAiMcpEverConnected`, `~/.claude/mcp-needs-auth-cache.json`.
- **⚠️ `~/.claude.json` is a single live-rewritten 66 KB file** holding `mcpServers`, `projects`, `skillUsage`, `oauthAccount`, and ~45 cache/telemetry keys — rewritten constantly by the running app, with **no `.bak` sibling**. Any full-file normalize→rewrite drops unmodeled keys. Treat as surgical-edit-only.
- **Skills / instructions / settings:** all symlinks into canonical `claude-configs/` (shared with Codex).
- **Plugins:** real `~/.claude/plugins/` with marketplace registry + 325 KB catalog cache + `blocklist.json` (a *blocklist*, not an allowlist). No `enabledPlugins` key exists.
- **Absent:** `~/.claude/agents/`, `~/.claude/commands/` do not exist on this host.

### Codex (`~/.codex`)
- **MCP:** `[mcp_servers.hindsight]`, `[mcp_servers.playwright]`, `[mcp_servers.context7]` in `config.toml` (0 comments — round-trip churn is moot here).
- **Hooks:** real system — `[[hooks.SessionStart]]`, `[[hooks.UserPromptSubmit]]`, `[[hooks.Stop]]` definition tables, **plus `[hooks.state]` (machine-owned, keyed by `<config-path>:<event>:<i>:<j>`, includes other projects)** and 30+ `[projects."…"]` trust entries. `[hooks.state]`/`[projects]` are written by Codex at runtime → **preserve-verbatim no-go regions**.
- **Marketplaces:** `[marketplaces.local-plugins]` (`source="/home/v"`, local).
- **Skills:** `~/.codex/skills` → same canonical tree as Claude (already unified). `skills.backup-*` sibling present.
- **Instruction file:** `~/AGENTS.md` → symlink to canonical `CLAUDE.md` (same inode as Claude's).

### Hermes (`~/.hermes`) — the divergent one
- **MCP (single location, rich enablement):** servers declared **only** in top-level `mcp_servers:` (e.g. a local `playwright_x` via `playwright-x-mcp.sh`). Enablement flows through `toolsets:` (a YAML **list** of bundles, line 8) with `inherit_mcp_toolsets: true` and `disabled_toolsets`. `mcp_reload_confirm: true` gates live reloads. (The `auxiliary.mcp:` block at line 203 is an **LLM auxiliary-model slot**, not MCP servers — do not confuse them.)
- **Live gateway:** `gateway.pid`/`gateway.lock`/`processes.json` present; `state.db` ~813 MB in **WAL mode**. Much state is in SQLite, not the text config. Writing `config.yaml` under the live gateway risks reload races — route through `mcp_reload_confirm`.
- **Skills:** `~/.hermes/skills/` — own real dir, **33 skills, 0 overlap with the 44 canonical** (e.g. `wrangler`, `durable-objects`, `agents-sdk`, `cloudflare-email-service` vs `brainstorming`, `deep-review`, `tenx`). A *different library*, not drifted copies. `skills:` config section is discovery (`external_dirs`/`template_vars`), not an allowlist.
- **Hooks / instructions:** `hooks:` section + `~/.hermes/hooks/` dir; instruction file = `~/.hermes/SOUL.md` (genuinely separate).
- **Config.yaml is large + hand-maintained:** 603 lines, ~40 sections, **21 comment lines**, `_config_version` (Hermes self-rewrites on version bumps). Requires comment/order-preserving edits.

## Implications for the design

1. **Three formats, one model — but lossy normalization is dangerous.** Preserve all unmodeled native keys/regions verbatim; never full-serialize.
2. **Instruction files are already unified for Claude+Codex** (one inode via canonical). Only `SOUL.md` is separate — low-value, defer.
3. **Skills are mostly solved.** Claude+Codex share the canonical tree (editing one edits both). Hermes is a **disjoint library** — *show divergence only*; do not "reconcile"/merge (that's a product decision, not a sync).
4. **MCP is the one genuinely-drifting, cleanly-mappable surface** (Claude `cloudflare-api`+project `playwright`; Codex `hindsight`/`playwright`/`context7`; Hermes `playwright_x`). This is where the format-mapping thesis is both testable and useful.
5. **Hermes adapter effort = toolset/inheritance model + ~40-section comment-preserving config + live-gateway reload** — *not* a phantom second MCP location.
6. **Symlink shared-identity is a hazard.** 5 surfaces (Claude+Codex skills, CLAUDE.md/AGENTS.md, settings.json) are the same files. "Edit in Claude" silently mutates Codex. Model identity, not per-harness presence.
7. **Project-scoped config matters** (Claude `projects.*` MCP toggles; Codex `[projects.*]`). A global-only inventory misses real state.
8. **Liveness + secrets.** All three harnesses are live; secrets sit beside config (`~/.hermes/.env|secrets|credentials`, `~/.codex/auth.json`, `oauthAccount` in `~/.claude.json` — note this means "never read secrets" can't be literal for `~/.claude.json`). Detect running harnesses and gate writes; read structure, never echo/commit secret values. `~/.hermes/auth.json.corrupt` on disk is a real prior instance of state corruption under a live harness.
