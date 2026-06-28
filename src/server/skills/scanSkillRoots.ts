import { readdirSync, statSync, existsSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { HARNESS_IDS, type HarnessId } from '../../shared/skillsContract';
import type { SkillRoots } from '../config/harnessPaths';
import { readSkillMetadata, type SkillMetadata } from './skillMetadata';

export interface RawSkill {
  harness: HarnessId;
  /** The skill directory as discovered under the configured root. */
  path: string;
  /** Resolved real path — the identity key (collapses symlinked roots). */
  realpath: string;
  metadata: SkillMetadata;
}

function isDir(p: string): boolean {
  try {
    return statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function safeRealpath(p: string): string {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
}

/** A skill is any directory that DIRECTLY contains a SKILL.md. */
function walk(harness: HarnessId, dir: string, out: RawSkill[]): void {
  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const entry of entries) {
    const child = join(dir, entry);
    if (!isDir(child)) continue;
    if (existsSync(join(child, 'SKILL.md'))) {
      out.push({
        harness,
        path: child,
        realpath: safeRealpath(child),
        metadata: readSkillMetadata(child),
      });
      // do not recurse into a skill's own subtree
    } else {
      walk(harness, child, out);
    }
  }
}

/**
 * Recursively discover skills under each configured harness root. Symlinked roots
 * (Claude/Codex → canonical) resolve to the same realpath so they can be collapsed
 * downstream. Missing roots are skipped, not errors.
 */
export function scanSkillRoots(roots: SkillRoots): RawSkill[] {
  const out: RawSkill[] = [];
  for (const harness of HARNESS_IDS) {
    const root = roots[harness];
    if (root && isDir(root)) walk(harness, root, out);
  }
  return out;
}
