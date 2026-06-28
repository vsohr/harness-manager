# FINDINGS

Non-obvious discoveries. Re-read at session start. Facts below were re-verified
against the live machine on 2026-06-27 after the design-review gate.

## Verified ground truth
- **Claude + Codex skills are the SAME files** (both symlink to canonical
  `/home/v/git/claude-configs/skills`). Editing "a Codex skill" edits Claude's too.
  Same for `CLAUDE.md` ↔ `~/AGENTS.md` (one inode) and `settings.json`.
  → model **identity, not per-harness presence**; "toggle skill off in Codex only"
  is impossible.
- **Hermes skills are a DISJOINT library:** 33 skills, **0 overlap** with the 44
  canonical. Not drifted copies — a different set (cloudflare/workers/agents-sdk vs
  brainstorming/deep-review/tenx). "Reconcile" is the wrong verb → *show divergence*.
- **Three config formats:** Claude JSON (`~/.claude.json`), Codex TOML, Hermes YAML.
- **`~/.claude.json` is one live-rewritten file with no `.bak`**, mixing MCP config
  with `oauthAccount` + 45 cache keys. Full-file rewrite drops unmodeled keys and
  races the running app. `~/.hermes/auth.json.corrupt` already exists as proof of
  this failure mode. → surgical subtree edits + mtime/hash compare-and-swap only.
- **Hermes MCP is SINGLE-location:** servers only in top-level `mcp_servers:`.
  Enablement is via `toolsets:` bundles + `inherit_mcp_toolsets`/`disabled_toolsets`,
  gated by `mcp_reload_confirm`. The `auxiliary.mcp:` block (config.yaml:203) is an
  LLM auxiliary-MODEL slot, **not** an MCP server list — do not confuse them.
- **`~/.claude/agents/` and `~/.claude/commands/` do NOT exist** on this host —
  2 of the 7 "surfaces" have zero on-disk instances. Don't model empty surfaces.
- **Codex `[hooks.state]` and `[projects]` are machine-owned**, rewritten by Codex
  at runtime → preserve-verbatim no-go regions; only edit `[[hooks.*]]` definitions.
- **Hermes runs a live gateway** (`gateway.pid`/`gateway.lock`) over an ~813 MB
  `state.db` in WAL mode. Much state is in SQLite, not the text config.

## Corrected earlier mistakes (caught by review)
- ❌ "Hermes MCP in two places (`mcp_servers:` + `toolsets.mcp:`)" — there is no
  `toolsets.mcp`. Single location; complexity is the toolset-inheritance model.
- ❌ "Every harness keeps `*.bak` siblings" — false for `~/.claude.json`.
- ❌ "Three instruction conventions, careful reconciliation" — Claude+Codex are
  already one inode; only `SOUL.md` is separate.
- ❌ Listing `~/.claude/agents/` and `~/.claude/commands/` as live surfaces.

## Process / tooling
- **`affaan-m/ECC`'s dashboard is read-only** (Open Terminal/README/Refresh/theme) —
  confirmed by reading `ecc_dashboard.py`. A content pack, not a manager. Ignore the
  inflated star counts in search summaries.
- **WebFetch's summarizer is unreliable on quantitative details.** Trust direct
  source reads over its numbers.
- **Sub-agent reports are leads, not ground truth.** Two reviewers conflicted on the
  Hermes-MCP-location fact; a 30-second machine check resolved it. Always verify
  load-bearing claims before baking them into docs.

## Security
- Secrets sit beside config: `~/.hermes/.env`, `~/.hermes/secrets/`,
  `~/.hermes/credentials/`, `~/.codex/auth.json`, `oauthAccount` in `~/.claude.json`.
  Read structure only; never echo/log/commit values. Because `~/.claude.json` mixes
  secrets with MCP config, a secret-*reference* model is required (read placeholders,
  preserve verbatim, never surface values).
