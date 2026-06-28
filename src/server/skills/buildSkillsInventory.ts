import { existsSync, realpathSync, statSync } from 'node:fs';
import {
  API_VERSION,
  HARNESS_IDS,
  type Diagnostic,
  type RootStatus,
  type Skill,
  type SkillsInventory,
} from '../../shared/skillsContract';
import type { SkillRoots } from '../config/harnessPaths';
import { scanSkillRoots, type RawSkill } from './scanSkillRoots';
import { collapseByRealpath } from './identity';
import { computeBreakdown } from './breakdown';

interface BuildOptions {
  /** Timestamp to stamp; injected so the builder stays deterministic for tests. */
  now?: number;
}

function rootStatuses(roots: SkillRoots): RootStatus[] {
  return HARNESS_IDS.map((harness) => {
    const path = roots[harness];
    try {
      if (!existsSync(path)) return { harness, path, status: 'missing' };
      if (!statSync(path).isDirectory()) return { harness, path, status: 'error' };
      return { harness, path, realpath: realpathSync(path), status: 'ok' };
    } catch {
      return { harness, path, status: 'error' };
    }
  });
}

function buildDiagnostics(skills: Skill[]): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  for (const s of skills) {
    if (s.metadataStatus === 'malformed') {
      diagnostics.push({
        code: 'MALFORMED_FRONTMATTER',
        message: `${s.name}: SKILL.md frontmatter is not valid YAML; using the directory name.`,
        skillIds: [s.id],
      });
    }
  }
  const byName = new Map<string, Skill[]>();
  for (const s of skills) {
    const arr = byName.get(s.name);
    if (arr) arr.push(s);
    else byName.set(s.name, [s]);
  }
  for (const [name, group] of byName) {
    if (group.length > 1) {
      diagnostics.push({
        code: 'DIVERGENT_NAME',
        message: `"${name}" exists at ${group.length} different realpaths; listed separately, not merged.`,
        skillIds: group.map((s) => s.id),
      });
    }
  }
  return diagnostics;
}

/** Assemble a `skills.v1` inventory from an already-scanned raw skill list. */
export function buildInventoryFromRaw(
  raw: RawSkill[],
  roots: SkillRoots,
  opts: BuildOptions = {},
): SkillsInventory {
  const skills = collapseByRealpath(raw);
  return {
    apiVersion: API_VERSION,
    generatedAtMs: opts.now ?? 0,
    roots: rootStatuses(roots),
    skills,
    breakdown: computeBreakdown(skills),
    diagnostics: buildDiagnostics(skills),
  };
}

/** Scan the configured roots and assemble the full `skills.v1` inventory. */
export function buildSkillsInventory(roots: SkillRoots, opts: BuildOptions = {}): SkillsInventory {
  const now = opts.now ?? Date.now();
  const { skills: raw, errors } = scanSkillRoots(roots);
  const inventory = buildInventoryFromRaw(raw, roots, { now });
  for (const e of errors) {
    inventory.diagnostics.push({
      code: 'SCAN_ERROR',
      message: `${e.harness}: ${e.path} — ${e.reason}`,
    });
  }
  return inventory;
}
