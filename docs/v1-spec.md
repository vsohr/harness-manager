# harness-manager — v1 spec (read-only truthful inventory)

Status: **DEFERRED.** Scope narrowed — the immediate deliverable is now
`docs/v0-skills-spec.md` (skills-only, read-only). This MCP+skills spec is the
next iteration after v0 ships.

## Decision context
- **We build it ourselves** in TypeScript (not forking claude-code-tool-manager,
  not vendoring amtiYo/agents). Review's safety/scope lessons carried forward.
- **v1 is READ-ONLY.** No config writes at all. Write path (MCP sync, surgical
  compare-and-swap + liveness guard) is v2.

## Goal
A localhost web app that reads Claude Code, Codex, and Hermes config and presents a
single **truthful inventory** of MCP servers and skills across all three — correctly
representing shared-identity, per-harness scope, and divergence — so the user can
*see* drift before anything edits it.

## In scope (v1)
- **Surfaces: MCP servers + skills only** (the two that genuinely diverge).
- **Read adapters:** Claude (JSON `~/.claude.json`), Codex (TOML `config.toml`),
  Hermes (YAML `config.yaml` + `~/.hermes/skills/`).
- **Discovery layer:** locate each harness (paths configurable, not hard-coded);
  report **observed liveness signals** (pidfiles/lockfiles/mtime churn) — *signals,
  not authoritative running state*.
- **Identity resolution (two strategies):**
  - *Skills* → `realpath` + deterministic dir-tree hash → collapse symlink-shared
    items (Claude+Codex canonical skills are one physical resource → shown once).
  - *MCP servers* → **semantic signature** (transport + command/url + args shape +
    env-key set). Never collapse merely because names match.
- **Scope awareness (per-harness, honest):**
  - Claude: `global` + `project` (`projects.*`, incl. `enabled/disabledMcpjsonServers`).
  - Hermes: `global` + `toolset` (`toolsets:` + `inherit_mcp_toolsets`/`disabled_toolsets`); **no project scope**.
  - Codex: `global`; `[projects.*]` treated as **trust metadata unless verified** to
    carry MCP enablement (verify against real machine during the Codex adapter task).
- **Divergence view:** Hermes-vs-canonical skills — overlap **computed and displayed**
  (not assumed constant); MCP presence matrix across harnesses.
- **Read-only web UI:** inventory matrix (item × harness) with identity + scope +
  provenance annotations, item detail drawer, and divergence summary.
- **Security (even read-only):** loopback bind, session token in launch URL,
  Origin/CSRF checks, no wildcard CORS.
- **Tests (TDD):** sanitized fixtures with **canary secrets**; parser, redaction,
  identity, scope, and acceptance tests.

## Out of scope (deferred)
- Any write/toggle/sync (v2 = MCP sync only, surgical CAS + liveness guard).
- Plugins/marketplaces, hooks, commands, agents surfaces.
- Instruction-file reconciliation (Claude+Codex already one inode; only SOUL.md left).
- Skill merge/"reconciliation" (disjoint libraries — show divergence only).
- Profiles; live MCP tool execution; multi-machine sync.

## Non-negotiable constraints (from review)
- Never read/echo/log/commit **secret values**; **secret-reference model** —
  `SecretSafeText = { literal } | { secret-ref, label, reason }`; env exposed as
  **keys only**. `~/.claude.json` mixes `oauthAccount` with MCP config, so redaction
  is structural, not file-level exclusion.
- **Never full-file serialize** native configs (v1 doesn't write at all).
- Model **identity, not per-harness presence**.
- **Don't model empty surfaces** (`~/.claude/agents`, `commands` absent on this host).
- Preserve-verbatim no-go regions for later writes: Codex `[hooks.state]`/`[projects]`,
  claude.json caches.

## Tech decisions (settled with Codex)
| Concern | Choice | Why |
|---------|--------|-----|
| Layout | single package (`src/server`, `src/client`, `src/shared`) | one local app; monorepo premature |
| Server | Fastify | typed routes + security hooks, less hand-rolling |
| TOML | smol-toml | sufficient for read-only Codex parsing |
| YAML | `yaml` (eemeli) `parseDocument` | preserves structure/comments/ranges for v2 writes |
| UI | React | TS/table-testing ecosystem, lower risk |
| Build | Vite | one flow: React dev + static build + Vitest |
| Tests | Vitest + Testing Library; Playwright smoke | unit + component + final browser check |

## Read-model shape (agreed)
Normalized item = **logical item + native envelope(s) + provenance + capabilities**.
Key types: `SecretSafeText`, `Provenance` (harness/path/realpath/section/lineRange/
scope/mtime/sourceHash), `NativeEnvelope` (nativeKind + redacted:true), `Identity`
(key + strategy + aliases), `InventoryItemBase` (identity/memberships/capabilities
incl. `writable:false` invariant), and `McpServerItem` / `SkillItem`. Full type
sketch lives in `PLAN.md`.

## Acceptance criteria (v1 "done")
1. App starts on localhost, read-only. **Proof of zero writes:** run the full API+UI
   session against *copied* fixture configs and assert their mtimes **and hashes** are
   unchanged. (Live-machine mtime is supporting evidence only — harnesses rewrite
   their own files.)
2. Inventory lists MCP servers for all 3 harnesses with **honest per-harness scope**
   (Claude global+project, Hermes global+toolset, Codex global) and source provenance
   (file + section each came from).
3. Skills shown with **shared-identity collapsed** (Claude+Codex canonical items
   appear once, labeled "shared via canonical"); Hermes skills shown as a separate
   library with **computed** overlap surfaced.
4. **No secret values** appear in UI, API responses, or logs — verified by a canary-
   secret test asserting the canaries never appear in any output.
5. All tests pass against sanitized fixtures (parse + redaction + identity + scope +
   acceptance).

## Open items to verify during build
- Whether Codex `[projects.*]` carries MCP enablement or is pure trust metadata.
- Hermes toolset→server enablement resolution (which servers are effectively on).
