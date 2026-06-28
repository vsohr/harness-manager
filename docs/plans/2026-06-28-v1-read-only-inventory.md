# harness-manager v1 (read-only inventory) Implementation Plan

> **For Claude:** Use executing-plans skill to implement this plan task-by-task.

**Goal:** A localhost web app that reads Claude/Codex/Hermes config and shows one truthful, read-only inventory of MCP servers and skills across all three (identity-aware, scope-honest, secret-safe).

**Architecture:** Single TS package. Per-harness read adapters parse native JSON/TOML/YAML into a normalized read-model (logical item + native envelope(s) + provenance + capabilities). An identity resolver collapses symlink-shared skills (realpath+tree-hash) and dedupes MCP servers by semantic signature. A Fastify server exposes a read-only `/api/inventory`; a React UI renders the matrix + divergence. No writes anywhere in v1.

**Tech Stack:** TypeScript (strict), Fastify, smol-toml, `yaml` (eemeli, `parseDocument`), React, Vite, Vitest + Testing Library, Playwright (smoke).

**Risks:**
- Accidental config writes → v1 has no write code; acceptance test asserts fixture mtimes+hashes unchanged after a full session.
- Secret leakage (`~/.claude.json` mixes `oauthAccount` with MCP) → structural secret-reference model + canary-secret tests on all output/logs.
- Wrong identity collapsing → two distinct strategies (skills: realpath+tree-hash; MCP: semantic signature), each with collapse / no-collapse tests.
- Over-modeling scope → honest per-harness scope (Claude global+project, Hermes global+toolset, Codex global); verify Codex `[projects.*]` semantics during Task 7.
- Hermes complexity (toolset inheritance, live gateway, 40-section file) → read-only `parseDocument`, `auxiliary.mcp` explicitly ignored, liveness is observed-signals only.

---

## Shared read-model (create in Task 1, extend as noted)

`src/shared/types.ts`:

```ts
export type HarnessId = 'claude' | 'codex' | 'hermes';
export type SurfaceKind = 'mcpServer' | 'skill';
export type ScopeKind = 'global' | 'project' | 'toolset';

export type SecretSafeText =
  | { kind: 'literal'; value: string }
  | { kind: 'secret-ref'; label: string; reason: string };

export interface Provenance {
  harness: HarnessId;
  path: string;
  realpath?: string;
  section: string;                 // e.g. "mcpServers.cloudflare-api"
  lineRange?: [number, number];
  scope: { kind: ScopeKind; id?: string; enabled?: boolean | 'inherited' };
  mtimeMs: number;
  sourceHash: string;
}

export type NativeKind =
  | 'claude.mcp.global' | 'claude.mcp.project'
  | 'codex.mcp' | 'hermes.mcp' | 'hermes.toolset'
  | 'skill.directory';

export interface NativeEnvelope {
  harness: HarnessId;
  nativeKind: NativeKind;
  nativeName: string;
  provenance: Provenance;
  redacted: true;
}

export interface Identity {
  key: string;                     // skill:<realpath>:<treeHash> | mcp:<semanticHash>
  strategy: 'physical-realpath-hash' | 'mcp-semantic-signature';
  realpath?: string;
  contentHash?: string;
  aliases: { harness: HarnessId; nativeName: string }[];
}

export interface InventoryItemBase {
  kind: SurfaceKind;
  identity: Identity;
  displayName: string;
  memberships: NativeEnvelope[];
  capabilities: {
    readable: true;
    writable: false;               // v1 invariant
    hasProjectScope: boolean;
    hasToolsetScope: boolean;
    physicallyShared: boolean;
  };
}

export interface McpServerItem extends InventoryItemBase {
  kind: 'mcpServer';
  transport: 'stdio' | 'http' | 'sse' | 'unknown';
  command?: SecretSafeText;
  args?: SecretSafeText[];
  url?: SecretSafeText;
  envKeys: string[];               // keys only, never values
}

export interface SkillItem extends InventoryItemBase {
  kind: 'skill';
  library: 'canonical-shared' | 'hermes';
  skillPath: string;
  title?: string;
  description?: string;
}

export type InventoryItem = McpServerItem | SkillItem;
export interface Inventory { items: InventoryItem[]; generatedAtMs: number; }
```

---

## Tasks

### Task 1: Scaffold + shared types [S]
**Depends on:** none
**Files:**
- Create: `package.json`, `tsconfig.json` (strict), `vite.config.ts`, `vitest.config.ts`, `src/shared/types.ts`, `src/server/inventory/buildInventory.ts` (stub)
- Test: `test/inventory.smoke.test.ts`

**Step 1 — failing test:**
```ts
import { buildInventory } from '../src/server/inventory/buildInventory';
test('buildInventory returns an empty inventory for no harnesses', async () => {
  const inv = await buildInventory({ harnesses: [] });
  expect(inv.items).toEqual([]);
});
```
**Step 2 — run, expect FAIL** (`buildInventory` not exported): `npx vitest run test/inventory.smoke.test.ts`
**Step 3 — minimal impl:** export `async function buildInventory(_opts): Promise<Inventory> { return { items: [], generatedAtMs: 0 }; }` (timestamp injected later, never `Date.now()` in tests).
**Step 4 — run, expect PASS.**
**Step 5 — commit:** `git commit -m "chore: scaffold package + shared read-model types"`

---

### Task 2: Path config + fixtures [M]
**Depends on:** 1
**Files:**
- Create: `src/server/config/paths.ts`, `test/fixtures/{claude,codex,hermes}/...`
- Test: `test/paths.test.ts`

**Failing test:** given a fake `home` dir, `resolveHarnessPaths({ home })` returns the three config paths + skills dirs **without hard-coding `/home/v`**.
```ts
const p = resolveHarnessPaths({ home: '/tmp/fakehome' });
expect(p.claude.configFile).toBe('/tmp/fakehome/.claude.json');
expect(p.hermes.skillsDir).toBe('/tmp/fakehome/.hermes/skills');
```
**Impl:** pure path-join from a `home` (default `os.homedir()`), each harness overridable via env (`HM_CLAUDE_CONFIG`, etc.). Fixtures: small sanitized copies of each real config with **canary secret strings** (`CANARY_OAUTH_xxx`, fake env values).
**Commit:** `feat: configurable harness path resolution + sanitized fixtures`

---

### Task 3: Secret-safe model + redaction [M]
**Depends on:** 1
**Files:**
- Create: `src/shared/secret.ts`, `src/server/security/redact.ts`, `src/server/logging.ts`
- Test: `test/redact.test.ts`

**Failing tests:**
- `toSecretSafe('cloudflare-api', {field:'command'})` → `{kind:'literal'}`; an `api_key`/`token`/`Authorization` field → `{kind:'secret-ref', label, reason}`.
- env objects → `envKeys` array, values dropped.
- a canary-secret string passed through `redactForLog` never appears in output.
**Impl:** allowlist of secret-bearing keys (api_key, token, secret, password, authorization, *_key, env values, oauthAccount.*). Redaction runs at the **boundary** (adapters return SecretSafeText; logger scrubs canaries defensively).
**Commit:** `feat: secret-reference model + boundary redaction`

---

### Task 4: Secure local server shell [M]
**Depends on:** 1
**Files:**
- Create: `src/server/app.ts`, `src/server/security/session.ts`, `src/server/index.ts`
- Test: `test/server.security.test.ts`

**Failing tests (via `app.inject`):**
- request without session token → 401.
- request with bad `Origin` → 403.
- valid token + loopback Origin → 200 on `/api/status`.
**Impl:** Fastify; bind `127.0.0.1`; random session token minted at boot, required via header; Origin/CSRF check hook; CORS off (no wildcard). `index.ts` prints launch URL with token.
**Commit:** `feat: loopback-only Fastify shell with session-token + origin guard`

---

### Task 5: Vertical slice — Claude global MCP → API → UI row [M]
**Depends on:** 2, 3, 4 — **walking skeleton / first checkpoint**
**Files:**
- Create: `src/server/adapters/claude.ts`, `src/server/routes/inventory.ts`, `src/client/App.tsx`, `src/client/main.tsx`
- Modify: `src/server/inventory/buildInventory.ts`
- Test: `test/slice.claude-global.test.ts`, `src/client/App.test.tsx`

**Failing tests:**
- adapter: Claude fixture `mcpServers.cloudflare-api` → one `McpServerItem` with `nativeKind:'claude.mcp.global'`, provenance section `mcpServers.cloudflare-api`, `writable:false`, no secret values.
- API: `GET /api/inventory` (authed) returns that item.
- UI: `<App>` fed the inventory renders one row with the server name + "claude" column.
**Impl:** minimal Claude JSON read (global `mcpServers` only); `buildInventory` calls the Claude adapter; route returns redacted inventory; React table renders rows.
**Commit:** `feat: vertical slice — Claude global MCP inventory end-to-end`

> **Checkpoint:** pipeline proven end-to-end. Tasks 6–11 extend adapters/surfaces in parallel; 12–14 finalize.

---

### Task 6: Claude project-scoped MCP [S]
**Depends on:** 5
**Files:** Modify `src/server/adapters/claude.ts`; Test `test/claude.project.test.ts`
**Failing test:** fixture with `projects["/x"].mcpServers` + `enabledMcpjsonServers`/`disabledMcpjsonServers` → project-scoped provenance with correct `enabled` flag.
**Impl:** iterate `projects.*`, emit `claude.mcp.project` envelopes with `scope.kind:'project'`, `scope.id`, `enabled`.
**Commit:** `feat: Claude project-scoped MCP with enable/disable state`

---

### Task 7: Codex MCP adapter [M]
**Depends on:** 5 (parsers independent of 6)
**Files:** Create `src/server/parsers/toml.ts`, `src/server/adapters/codex.ts`; Test `test/codex.mcp.test.ts`
**Failing tests:** `[mcp_servers.hindsight|playwright|context7]` → three items; **`[hooks.state]` and `[projects]` are NOT modeled as MCP servers**. Add an assertion documenting whether `[projects.*]` carries MCP enablement (verify against real `~/.codex/config.toml`; record finding in FINDINGS.md).
**Impl:** smol-toml parse; map `[mcp_servers.*]`; ignore non-MCP tables.
**Commit:** `feat: Codex TOML MCP adapter (hooks.state/projects excluded)`

---

### Task 8: Hermes MCP adapter [M]
**Depends on:** 5
**Files:** Create `src/server/parsers/yaml.ts`, `src/server/adapters/hermes.ts`; Test `test/hermes.mcp.test.ts`
**Failing tests:** top-level `mcp_servers:` parsed → items; `toolsets`/`inherit_mcp_toolsets`/`disabled_toolsets` reflected as `scope.kind:'toolset'` enablement; **`auxiliary.mcp` (model slot) is ignored**.
**Impl:** `parseDocument` (read-only now, structure-preserving for v2); resolve toolset enablement to per-server `enabled: boolean|'inherited'`.
**Commit:** `feat: Hermes YAML MCP adapter with toolset enablement`

---

### Task 9: Liveness / discovery signals [S]
**Depends on:** 2
**Files:** Create `src/server/discovery/harnessDiscovery.ts`; Test `test/discovery.test.ts`
**Failing test:** Hermes fixture with `gateway.pid`/`gateway.lock` → `signals: ['pidfile','lockfile']`; missing files → `present:false` (not an error). Report **observed signals, not authoritative alive/dead**.
**Commit:** `feat: harness discovery + observed liveness signals`

---

### Task 10: Skill scanner [M]
**Depends on:** 2, 3
**Files:** Create `src/server/adapters/skills.ts`, `src/server/inventory/skillMetadata.ts`; Test `test/skills.scan.test.ts`
**Failing tests:** Claude + Codex skill roots symlinked to one canonical fixture dir → **two memberships over one physical directory**; Hermes real dir → separate `library:'hermes'` items. SKILL.md frontmatter (name/description) parsed; secret-safe.
**Commit:** `feat: skill scanner (canonical-shared vs hermes libraries)`

---

### Task 11: Identity resolver [M]
**Depends on:** 10 (and consumes 5–8 MCP items)
**Files:** Create `src/server/inventory/identity.ts`; Test `test/identity.test.ts`
**Failing tests:**
- skills: two symlinked roots → collapse to one item by realpath+tree-hash; same name at different realpath → **not** collapsed.
- MCP: identical transport+command+args+envKeys across harnesses → collapse by semantic signature; same name but different command → **not** collapsed.
**Impl:** skill key `skill:<realpath>:<treeHash>`; MCP key `mcp:<sha256(canonical signature)>`; merge `aliases`/`memberships`; set `physicallyShared`.
**Commit:** `feat: dual-strategy identity resolution (realpath vs semantic signature)`

---

### Task 12: Inventory API + divergence [M]
**Depends on:** 5, 6, 7, 8, 11
**Files:** Modify `src/server/routes/inventory.ts`; Create `src/server/routes/status.ts`, `src/server/inventory/divergence.ts`; Test `test/api.inventory.test.ts`
**Failing tests:** `/api/inventory` returns the merged MCP+skill matrix with provenance + capabilities, every item `writable:false`, **zero canary secrets** in the JSON; divergence endpoint returns **computed** Hermes-vs-canonical overlap (not a hard-coded number).
**Commit:** `feat: full inventory API + computed divergence`

---

### Task 13: UI matrix + detail + divergence [M]
**Depends on:** 12
**Files:** Create `src/client/components/InventoryTable.tsx`, `ItemDetail.tsx`, `DivergenceSummary.tsx`; Test `src/client/*.test.tsx`
**Failing tests:** table renders harness columns; "shared via canonical" badge on collapsed skills; project/toolset scope labels; Hermes divergence summary shows computed counts.
**Impl:** match a clean, existing-tool-like table aesthetic (per UI guidance — no novel design); read-only affordances only.
**Commit:** `feat: read-only inventory UI (matrix + detail + divergence)`

---

### Task 14: Acceptance verification [M]
**Depends on:** 12, 13
**Files:** Create `tests/acceptance/readOnly.spec.ts`, `tests/e2e/inventory.spec.ts`
**Failing tests:**
- **read-only proof:** snapshot mtimes+hashes of *copied* fixture configs, run a full API+UI session, assert unchanged.
- **no-secrets sweep:** assert canaries absent from API responses + captured logs.
- Playwright smoke: app boots, matrix renders, one known server + the shared-skill badge visible.
**Commit:** `test: v1 acceptance — read-only proof, no-secrets sweep, e2e smoke`

---

## Dependency map

```
1 ─┬─ 2 ─┬─ 5 ─┬─ 6 ─┐
   ├─ 3 ─┤     ├─ 7 ─┤
   └─ 4 ─┘     └─ 8 ─┤
        2 ── 9       │
     2,3 ── 10 ── 11 ┤
                     └─ 12 ── 13 ── 14
```
**Parallelizable after Task 5:** {6, 7, 8, 9} and the {10→11} chain run concurrently (disjoint files). 12 is the join point.

## Notes for execution
- TDD strictly: failing test → run → minimal impl → pass → commit, every task.
- No `Date.now()`/`Math.random()` inside tested code paths — inject timestamps.
- Build in a dedicated worktree off an initial commit (see executing-plans handoff).
- Verify-on-build items: Codex `[projects.*]` MCP semantics (Task 7); Hermes toolset→server enablement (Task 8). Record findings in FINDINGS.md.
