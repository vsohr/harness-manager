# v0 Skills Inventory — UI Design

Design rationale for the read-only skills inventory. The reviewable prototype is
`v0-skills-ui-mockup.html` (open in a browser). The UI binds to the `skills.v1`
contract (`docs/v0-skills-spec.md`).

## Direction
**Control plane / industrial-utilitarian, dark-first.** This is a local developer
tool for inspecting agent-harness config — it should feel like a precise instrument,
not a marketing page. Data-dense but calm; monospace for anything that is literally
on disk (skill names, paths, realpaths); generous hairline structure over heavy fills.

**The one thing it must make obvious:** Claude and Codex are the *same* skills (one
canonical library via symlink), and Hermes is a *separate, disjoint* library. The
whole layout is organized around that set-relationship, not a flat list.

## Aesthetic tokens

**Type** (two fonts, distinctive, no Inter/Roboto):
- Display/headings: **Space Grotesk** (600/500)
- Data/labels/paths: **IBM Plex Mono** (400/500)
- Modular scale 1.25; line-length capped ~72ch for descriptions.

**Color — dark (primary):**
| Token | Value | Use |
|-------|-------|-----|
| `--bg` | `#0c0e11` | app background (60%) |
| `--surface` | `#14181d` | panels/cards (30%) |
| `--surface-2` | `#1b212a` | raised rows, drawer |
| `--border` | `#262d37` | hairlines |
| `--text` | `#e7ecf2` | primary text |
| `--text-dim` | `#94a1b0` | secondary |
| `--text-faint` | `#62707e` | captions/paths |
| `--claude` | `#e2a03f` | Claude accent (amber) |
| `--codex` | `#2dd4a7` | Codex accent (teal) |
| `--hermes` | `#8b7bf7` | Hermes accent (periwinkle) |
| `--shared` | `#cdd6e0` | "shared" relationship (neutral bright) |
| success/warn/error/info | `#3fb950` / `#d9a23b` / `#e5534b` / `#58a6ff` | diagnostics/states |

**Color — light** (designed in parallel, toggled): `--bg #f6f7f9`, `--surface #fff`,
`--surface-2 #eef1f4`, `--border #dde2e8`, `--text #11161c`, `--text-dim #4a5663`,
`--text-faint #75828f`; same accents darkened ~8% for 4.5:1 contrast.

**Spacing:** 8px grid (4px for tight). **Radius:** 6px panels, 4px chips.
**Depth:** near-black base + faint noise grain + a 1px dotted grid wash for atmosphere;
panels lifted by hairline borders + low-alpha shadows, not glows.

## Information architecture (top → bottom)
1. **Topbar** — wordmark `harness-manager`, context `skills · read-only`, a
   **READ-ONLY** lock chip (the app's defining constraint, stated up front),
   `generatedAt`, theme toggle, refresh (re-fetch only).
2. **Overview band** — three stat blocks (total logical skills; per-harness counts as
   accent chips) + a **partition bar** (shared / hermesOnly / canonicalOnly / other)
   and a compact **two-library set view** (canonical-shared ↔ Hermes, drawn as
   disjoint) that visually states the core story.
3. **Roots strip** — the three harness roots with realpath + status; Claude & Codex
   rendered **linked** (same realpath) so symlink-shared identity is visible, not
   implied.
4. **Skills table** — toolbar (search + filter chips: All / Shared / Hermes-only /
   Canonical-only / Diagnostics) then rows: name (mono) · description (truncated,
   `title` on hover) · library badge · partition badge · **harness presence**
   (C/X/H indicators lit per harness, with a "link" tie between C+X when shared) ·
   sources count. Row click → detail drawer.
5. **Detail drawer** (slide-over) — full name/description, `metadataStatus`, every
   `source` (harness, path, realpath), and any diagnostics for that skill.
6. **Diagnostics disclosure** — global count chip; expands to the `diagnostics[]`
   list (malformed frontmatter, `DIVERGENT_NAME`).

## States (the last 10%)
- **Loading:** skeleton rows matching the real table layout + shimmer; overview
  numbers as pulsing placeholders.
- **Empty:** "No skills found under any harness root" + the resolved roots so the
  user can see *where* we looked (actionable, not just "no data").
- **Error:** explains which root failed + that data is read-only/safe; offers retry.
- **Per-row:** hover lift, focus ring (visible + aesthetic), `fallback-name`/
  `malformed` rows carry an amber dot + diagnostic.

## Motion
One orchestrated load: topbar → overview → roots → rows stagger in (20ms step,
ease-out, ≤320ms total). Drawer slides 240ms ease-out. Row/chip hovers 160ms. All
gated by `prefers-reduced-motion`.

## Accessibility
- Semantic `<table>` with `<th scope>`; presence indicators have `aria-label`
  ("present in Claude, Codex"); not color-only — each harness indicator also shows its
  initial letter and a filled/hollow shape.
- Filter chips are real `role="tab"`/buttons; drawer is a focus-trapped dialog with
  `aria-labelledby`, Esc to close, restore focus.
- Contrast ≥4.5:1 body / ≥3:1 chips in both themes; visible focus rings; `title`
  truncation.

## Contract mapping (`skills.v1`)
| UI element | Field |
|---|---|
| presence indicators / link tie | `skill.harnesses`, `skill.shared`, `skill.sources[].realpath` |
| library badge | `skill.library` |
| partition badge + bar | `skill.partition`, `breakdown.partitions` |
| name / description (mono) | `skill.name`, `skill.description` |
| amber diagnostic dot | `skill.metadataStatus` !== 'ok' |
| roots strip | `roots[]` (path/realpath/status) |
| stat blocks | `breakdown.totalLogicalSkills`, `breakdown.perHarnessCount` |
| diagnostics disclosure | `diagnostics[]` |
| READ-ONLY chip | constant (no write affordances anywhere) |

The UI renders **only** these fields — no control writes, no edit affordances —
matching the read-only invariant.
