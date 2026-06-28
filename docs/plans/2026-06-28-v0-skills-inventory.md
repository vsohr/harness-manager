# harness-manager v0 (skills inventory, read-only) Implementation Plan

> **For Claude:** Use executing-plans skill to implement this plan task-by-task.

**Goal:** A localhost web app that lists every skill across Claude/Codex/Hermes and shows the breakdown — read-only, identity-aware (symlink-shared skills collapse), UI supplied later by the user.

**Architecture:** Single TS package. A skill scanner recursively finds `SKILL.md` directories under each configured harness root, parses frontmatter, and collapses by `realpath` into logical skills with per-harness `sources`. A Fastify loopback server serves the versioned `skills.v1` contract at `GET /api/skills`. A throwaway React page proves the seam; the real UI drops in later.

**Tech Stack:** TypeScript (strict), Fastify, gray-matter, React, Vite, Vitest + Testing Library.

**Risks:**
- Accidental writes → no write code; acceptance test asserts fixture mtimes+hashes unchanged.
- Missing nested skills → "directory with a `SKILL.md` at any depth" rule + fixture with `learned/<x>/SKILL.md`.
- False identity collapse → realpath-only; fixture proves same-name/different-realpath stays separate; no content hashing.
- Ambiguous partitions → disjoint `shared`/`hermesOnly`/`canonicalOnly`/`other` + separate `library` field.
- UI churn → freeze the `skills.v1` contract before the placeholder; real UI integrates against it.

---

## Shared contract (create in Task 1)

`src/shared/skillsContract.ts`:
```ts
export const API_VERSION = 'skills.v1' as const;
export const HARNESS_IDS = ['claude', 'codex', 'hermes'] as const;
export type HarnessId = typeof HARNESS_IDS[number];

export type MetadataStatus = 'ok' | 'fallback-name' | 'malformed';
export type Library = 'canonical' | 'hermes' | 'other';
export type Partition = 'shared' | 'hermesOnly' | 'canonicalOnly' | 'other';

export interface SkillSource { harness: HarnessId; path: string; realpath: string; }
export interface Skill {
  id: string;                 // skill_<sha256(realpath)>
  name: string;
  description?: string;
  metadataStatus: MetadataStatus;
  library: Library;
  partition: Partition;
  shared: boolean;
  harnesses: HarnessId[];
  sources: SkillSource[];
}
export interface RootStatus { harness: HarnessId; path: string; realpath?: string; status: 'ok' | 'missing' | 'error'; }
export interface Breakdown {
  totalLogicalSkills: number;
  perHarnessCount: Record<HarnessId, number>;
  partitions: Record<Partition, number>;
}
export interface Diagnostic { code: string; message: string; skillId?: string; }
export interface SkillsInventory {
  apiVersion: typeof API_VERSION;
  generatedAtMs: number;
  roots: RootStatus[];
  skills: Skill[];
  breakdown: Breakdown;
  diagnostics: Diagnostic[];
}
```

---

## Tasks

### Task 1: Scaffold + frozen contract [S]
**Depends on:** none
**Files:** Create `package.json`, `tsconfig.json` (strict), `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/shared/skillsContract.ts`; Test `test/skillsContract.test.ts`
**Step 1 — failing test:**
```ts
import { API_VERSION, HARNESS_IDS } from '../src/shared/skillsContract';
test('contract constants', () => {
  expect(API_VERSION).toBe('skills.v1');
  expect(HARNESS_IDS).toEqual(['claude', 'codex', 'hermes']);
});
```
**Step 2 — run, expect FAIL:** `npx vitest run test/skillsContract.test.ts`
**Step 3 — implement** the contract module (types above).
**Step 4 — run, expect PASS.**
**Step 5 — commit:** `chore: scaffold package + frozen skills.v1 contract`

---

### Task 2: Configurable harness skill roots [S]
**Depends on:** 1
**Files:** Create `src/server/config/harnessPaths.ts`; Test `test/harnessPaths.test.ts`
**Failing test:** `resolveSkillRoots({ home:'/tmp/fh', env:{} })` → claude `/tmp/fh/.claude/skills`, codex `/tmp/fh/.codex/skills`, hermes `/tmp/fh/.hermes/skills`; env overrides (`HM_CLAUDE_SKILLS` etc.) win; **no `/home/v` literals**.
**Implement:** pure path-join from `home` (default `os.homedir()`), per-harness env override.
**Commit:** `feat: configurable harness skill roots`

---

### Task 3: SKILL.md frontmatter parser [S]
**Depends on:** 1
**Files:** Create `src/server/skills/skillMetadata.ts`; Test `test/skillMetadata.test.ts`
**Failing tests (table):** valid YAML → `{name, description, status:'ok'}`; missing frontmatter → `{name: <basename>, status:'fallback-name'}`; malformed YAML → `{name:<basename>, status:'malformed'}` (never throws); non-string `name`/`description` → coerced/ignored with `fallback-name`.
**Implement:** `readSkillMetadata(dir)` uses gray-matter; wraps parse in try/catch; basename fallback.
**Commit:** `feat: resilient SKILL.md frontmatter parsing`

---

### Task 4: Recursive scanner + fixtures [M]
**Depends on:** 2, 3
**Files:** Create `src/server/skills/scanSkillRoots.ts`, `test/helpers/skillFixtures.ts`; Test `test/scanSkillRoots.test.ts`
**Fixture builder** (`skillFixtures.ts`) makes a temp dir: a canonical dir with `tenx/SKILL.md`, `learned/nested-skill/SKILL.md`, a loose `notes.md`, a `.system/sys-skill/SKILL.md`, and a malformed-frontmatter skill; **two symlinks** (claude, codex roots) → canonical; a separate `hermes/skills` real dir with `wrangler/SKILL.md`.
**Failing tests:** scanning a root yields a `RawSkill[]` of `{dir, realpath, harness, metadata}`; finds the nested `learned/nested-skill` and `.system/sys-skill`; **skips `notes.md`**; symlinked claude+codex roots each emit a source (collapse happens in Task 5).
**Implement:** recursive walk; a dir is a skill iff it directly contains `SKILL.md`; don't recurse into a skill dir's children; resolve `realpath`.
**Commit:** `feat: recursive skill scanner + shared test fixtures`

---

### Task 5: Identity collapse + breakdown [M]
**Depends on:** 4
**Files:** Create `src/server/skills/identity.ts`, `src/server/skills/breakdown.ts`, `src/server/skills/buildSkillsInventory.ts`; Test `test/skillsInventory.test.ts`
**Failing tests:**
- two symlinked roots → **one** logical skill with two `sources`, `shared:true`, `harnesses:['claude','codex']`, `partition:'shared'`, `library:'canonical'`.
- Hermes skill → separate, `partition:'hermesOnly'`, `library:'hermes'`.
- same `name`, different realpath → **two** skills + a `DIVERGENT_NAME` diagnostic.
- `breakdown` counts/partitions computed correctly; `id = skill_<sha256(realpath)>`.
**Implement:** group `RawSkill[]` by realpath → `Skill`; derive `harnesses`/`shared`/`partition`/`library`; compute `Breakdown`; collect diagnostics. `generatedAtMs` injected by caller (no `Date.now()` in tested code).
**Commit:** `feat: realpath identity collapse + computed breakdown`

---

### Task 6: Fastify /api/skills [S/M]
**Depends on:** 5
**Files:** Create `src/server/app.ts`, `src/server/routes/skills.ts`, `src/server/index.ts`; Test `test/apiSkills.test.ts`
**Failing tests (via `app.inject`):** `GET /api/skills` → 200, body matches `skills.v1` (apiVersion + skills + breakdown + diagnostics), `Cache-Control: no-store`; `GET /api/status` → 200. Server binds `127.0.0.1`.
**Implement:** Fastify app; route calls `buildSkillsInventory(resolveSkillRoots())` and stamps `generatedAtMs`; `index.ts` boots + prints the local URL.
**Commit:** `feat: read-only /api/skills + /api/status`

---

### Task 7: Throwaway React seam [S]
**Depends on:** 6 — **then PAUSE for the user's UI**
**Files:** Create `src/client/api/skills.ts`, `src/client/App.tsx`, `src/client/main.tsx`; Test `src/client/App.test.tsx`
**Failing test:** `<App>` given a mocked `fetchSkills()` renders the logical-skill count and a bare list (name + harness badges) — **placeholder only, no real design**.
**Implement:** `fetchSkills()` typed to `SkillsInventory`; minimal render. This is the integration seam; the user's UI replaces `App.tsx` against the same contract.
**Commit:** `feat: placeholder skills UI bound to skills.v1 (pending real UI)`

---

### Task 8: Acceptance proof [S/M]
**Depends on:** 6 (and 7)
**Files:** Create `test/acceptance/skillsReadOnly.test.ts`
**Failing tests:** snapshot fixture dirs' mtimes + content hashes, run a full `buildSkillsInventory` + `/api/skills` session, assert **unchanged**; assert breakdown partition sums == totalLogicalSkills; run `tsc --noEmit` clean.
**Commit:** `test: v0 acceptance — read-only proof + breakdown integrity`

---

## Dependency map
```
1 ─┬─ 2 ─┐
   └─ 3 ─┴─ 4 ── 5 ── 6 ── 7
                        └── 8
```
Tasks 2 and 3 parallelize after 1. **T7 is the stop point** — real UI integrates after the user supplies it. T8 can run alongside T7.

## Notes for execution
- Strict TDD: failing test → run → minimal impl → pass → commit.
- Inject `generatedAtMs`; never `Date.now()` in tested code.
- Build in a dedicated worktree off an initial commit (executing-plans handoff).
- After the user supplies the UI → Task 9 (not yet planned): replace `App.tsx`, wire to `skills.v1`, add component/e2e tests, match the supplied design exactly (no novel design).
