# PROGRESS

## Current phase
**v0 planned + UI designed & reviewed.** Decision: build it ourselves (TS, local web
app), read-only. Immediate scope narrowed to **skills-only** (`docs/v0-skills-spec.md`
+ `docs/plans/2026-06-28-v0-skills-inventory.md`, co-developed with Codex). Broader
MCP+skills spec deferred (`docs/v1-spec.md`).

UI design done in-house (control-plane aesthetic): `docs/design/v0-skills-ui.md` +
`docs/design/v0-skills-ui-mockup.html`. Reviewed by an independent Claude sub-agent
(verdict: revise — direction good, but a fatal JS bug + a11y blockers). All findings
fixed and **verified** (script parses + render() runs in a DOM stub; counts
self-consistent; focus-trap/light-tokens/contrast/empty-state addressed).

UI re-render gate **PASSED** (Playwright, both themes + drawer/focus-trap + empty
state, zero JS errors). Docs committed on `main` (a833a76). Build underway in worktree
`worktrees/v0-skills` (branch `v0-skills`).

## Execution log (v0 plan) — COMPLETE
- [x] Task 1 — scaffold + frozen `skills.v1` contract
- [x] Task 2 — configurable harness skill roots
- [x] Task 3 — resilient SKILL.md frontmatter parser
- [x] sec — dropped gray-matter → eemeli `yaml` (cleared js-yaml advisory; audit clean)
- [x] Task 4 — recursive scanner + fixtures
- [x] Task 5 — realpath identity collapse + breakdown + diagnostics
- [x] checkpoint — cross-vendor read-pipeline review (Codex+Claude) → hardening (cycle guard, partition consistency, scan errors, BOM/whitespace)
- [x] Task 6 — read-only Fastify /api/skills + /api/status
- [x] Task 7 — placeholder React seam bound to skills.v1
- [x] Task 8 — acceptance: read-only proof + breakdown integrity

**Status: 35 tests green, tsc clean, 0 npm vulns.** Real-data smoke (live server):
163 logical skills — claude 48 ≡ codex 48 (shared canonical), hermes 115 hermesOnly,
4 DIVERGENT_NAME diagnostics. Stack: vitest 4, typescript 6, fastify 5, react 19, vite.

## Next
- Port the reviewed control-plane design (`docs/design/v0-skills-ui-mockup.html`) into
  the React app (the placeholder is just a seam) — optionally its own review gate.
- Optional pre-merge deep-review, then merge `v0-skills` → `main`.

## What this is
A tool to view/manage/sync agent config (skills, MCP, plugins, agents, hooks,
commands, instruction files) across Claude Code, Codex, and Hermes — so they stop
drifting. Originally scoped as a from-scratch local web app.

## Review verdict (consensus of 4 reviewers)
- **Don't build the sync engine from scratch, and don't fork the Rust app.**
  Recommended: **extend/vendor the `amtiYo/agents` engine model + add a Hermes
  adapter + thin local web UI.** (2 explicit votes; 0 defending build-fresh.)
- **v1 must be READ-ONLY.** The proposed write path corrupts config:
  `~/.claude.json` is live-rewritten, holds everything, has no `.bak`; full-file
  rewrite drops keys (`auth.json.corrupt` is real precedent).
- **Only 2 surfaces genuinely drift:** MCP servers + Hermes-vs-canonical skills.
  Commands/agents don't exist on this host; instruction files already unified;
  plugins have no Hermes target. The "7 surfaces × sync" scope was ~3.5× inflated.
- **Model identity, not presence** (symlink-shared skills/instructions).
- **Run an afternoon spike before any plan:** can `amtiYo/agents`' model represent
  Hermes (toolset inheritance + reload) without core surgery? That answers
  build-vs-extend definitively.

## Verified facts (see FINDINGS.md / harness-layout.md)
Corrected 4 doc errors via live-machine check: Hermes MCP is single-location (no
`toolsets.mcp`); `~/.claude.json` has no `.bak`; Claude+Codex instruction files are
one inode; `~/.claude/agents`+`commands` don't exist. Hermes skills 0% overlap with
canonical.

## Recommended revised direction (pending user OK)
1. **Afternoon spike:** clone `amtiYo/agents` + `claude-code-tool-manager`; attempt a
   throwaway Hermes adapter in the amtiYo model. Measure fit.
2. **v1 = read-only "truthful inventory":** presence × harness for MCP + skills,
   surfacing (a) symlink shared-identity, (b) global-vs-project scope. Plus a
   Hermes-vs-canonical skill divergence view.
3. **First (only) write later = MCP-server sync** with diff-before-write + "auth not
   transferred" warning + liveness guard + surgical/CAS patching.
4. Defer/cut: generic toggle, skill reconciliation, plugin cross-sync, instruction
   reconciliation, profiles, live MCP tool-execution.

## Open decisions for user
- Direction: spike-then-decide (recommended) vs commit to extend-amtiYo now vs keep
  build-fresh.
- (Later) UI framework; whether canonical store is an authority or just another
  managed location (review says: NOT an authority in v1 — live-manage-in-place).

## Blockers / risks
- Live harnesses + secrets beside config; Hermes 813 MB WAL state.db; round-trip
  fidelity on hand-edited Hermes `config.yaml`.

## Notes
- Repo: vsohr/harness-manager (empty, branch main). Docs updated post-review; **not
  yet committed/pushed** — awaiting user go-ahead.
- architecture.md carries a review banner and is pending rewrite after the direction
  decision.
