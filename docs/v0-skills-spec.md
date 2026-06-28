# harness-manager — v0 spec (skills inventory, read-only)

Status: agreed with Codex co-planning pass (2026-06-28). Basis for
`docs/plans/2026-06-28-v0-skills-inventory.md`. Narrowed scope per user; MCP +
everything else deferred to `docs/v1-spec.md` (a later iteration).

## Goal
A localhost web app that **lists every skill we have** and shows a **Claude / Codex /
Hermes breakdown**. Read-only. The UI design will be supplied by the user.

## In scope (v0)
- **Skills only.** No MCP, plugins, hooks, commands, agents, or instruction files.
- **Per-harness skill discovery** (paths configurable via env, not hard-coded):
  `~/.claude/skills`, `~/.codex/skills`, `~/.hermes/skills`.
- **Skill definition:** *any directory containing an immediate child `SKILL.md`, at
  any depth under a root.* Find nested skills (canonical `learned/<x>/SKILL.md`,
  Hermes category nesting). Skip loose non-skill files (e.g. a stray `.md`). Include
  dot-dirs (`.system`/`.archive`) — they hold real skills; an ignore policy is a
  later add, not v0.
- **Per-skill metadata:** `name` + `description` from `SKILL.md` frontmatter (via
  `gray-matter`). Malformed/missing frontmatter does **not** drop the skill — fall
  back `name` to the directory basename, omit `description`, attach a diagnostic.
- **Identity (realpath only):** collapse skills that share the same directory
  `realpath` — Claude + Codex resolve to the same canonical dir, so a shared skill is
  **one logical skill with two sources**. Hermes resolves elsewhere → separate. Same
  `name` + different realpath = **divergent, not shared** (attach a `DIVERGENT_NAME`
  diagnostic; do not merge). **No content hashing in v0** (a future
  `duplicateContentCandidate` diagnostic, never collapse logic).
- **Breakdown (disjoint partitions):**
  - `shared` — one realpath with >1 harness source (today Claude+Codex).
  - `hermesOnly` — only Hermes.
  - `canonicalOnly` — only Claude **or** only Codex (e.g. the shared symlink broke).
  - `other` — unexpected/future.
  Plus a separate `library` field (`canonical` | `hermes` | `other`) and
  per-harness counts. All **computed from disk**, never hard-coded.
- **Read-only API:** `GET /api/skills` (versioned contract below), `Cache-Control:
  no-store`; `GET /api/status`.
- **UI:** thin placeholder until the user supplies the real UI; a stable contract so
  their UI drops in without backend changes.
- **Tests (TDD):** fixtures with two symlinked roots → one canonical dir, a separate
  Hermes dir, a nested skill, a loose `.md`, and a malformed-frontmatter skill.

## Out of scope (deferred)
- MCP servers and all other surfaces (`docs/v1-spec.md`).
- Any edit / toggle / sync / write.
- Secret redaction machinery — v0 reads skill **directories** (`SKILL.md` docs), not
  secret-bearing config files. (Still: only emit parsed `name`/`description`/`path`,
  not raw arbitrary file bodies.)
- Session-token/CSRF hardening — loopback bind only for a read-only local viewer.
- Content-hash dedup, search/filter polish, ignore policies, multi-machine.

## Non-negotiable constraints
- **No writes.** Skill directories' mtimes/hashes unchanged after any session.
- Model **identity, not per-harness presence** (symlink-shared = one logical skill).
- **Don't hard-code overlap/counts** — compute from disk.
- Paths configurable (no hard-coded `/home/v`).

## `/api/skills` contract (v0 — the UI binds to this)
```jsonc
{
  "apiVersion": "skills.v1",
  "generatedAtMs": 0,
  "roots": [
    { "harness": "claude", "path": "~/.claude/skills", "realpath": "/...", "status": "ok" }
  ],
  "skills": [
    {
      "id": "skill_<sha256(realpath)>",
      "name": "tenx",
      "description": "Use before proposing...",
      "metadataStatus": "ok",          // ok | fallback-name | malformed
      "library": "canonical",          // canonical | hermes | other
      "partition": "shared",           // shared | hermesOnly | canonicalOnly | other
      "shared": true,
      "harnesses": ["claude", "codex"],
      "sources": [
        { "harness": "claude", "path": "~/.claude/skills/tenx", "realpath": "/home/v/git/claude-configs/skills/tenx" }
      ]
    }
  ],
  "breakdown": {
    "totalLogicalSkills": 0,
    "perHarnessCount": { "claude": 0, "codex": 0, "hermes": 0 },
    "partitions": { "shared": 0, "hermesOnly": 0, "canonicalOnly": 0, "other": 0 }
  },
  "diagnostics": []                     // e.g. malformed frontmatter, DIVERGENT_NAME
}
```

## Acceptance criteria (v0 "done")
1. Read-only: fixture skill dirs' mtimes/hashes unchanged after a full API session.
2. `GET /api/skills` returns the versioned contract: all skills across the three
   harnesses, each with `harnesses[]`, `shared`, `partition`, `library`, `sources`.
3. Breakdown counts + disjoint partitions are **computed** (on this host: Claude≡Codex
   shared, Hermes disjoint — derived, not assumed).
4. Shared skills collapse to one entry (two sources); Hermes skills separate;
   divergent same-name skills are not merged and raise a diagnostic.
5. Tests pass against fixtures (metadata + scanner + identity + breakdown + read-only).

## UI handoff
Build data + API + a throwaway placeholder first. **Pause for the user's UI** before
the final UI task; integrate against the stable `skills.v1` contract.

## Tech
TypeScript (strict), Fastify (loopback), React + Vite, Vitest + Testing Library,
`gray-matter` for frontmatter. Single package: `src/server`, `src/client`,
`src/shared`.
