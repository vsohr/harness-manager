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

export interface ScanError {
  harness: HarnessId;
  path: string;
  reason: string;
}

export interface ScanResult {
  skills: RawSkill[];
  errors: ScanError[];
}

const MAX_DEPTH = 64;

interface WalkCtx {
  skills: RawSkill[];
  errors: ScanError[];
  /** Real paths of container dirs already entered — prevents symlink-cycle loops. */
  visited: Set<string>;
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
function walk(harness: HarnessId, dir: string, depth: number, ctx: WalkCtx): void {
  if (depth > MAX_DEPTH) {
    ctx.errors.push({ harness, path: dir, reason: 'max recursion depth exceeded' });
    return;
  }
  const real = safeRealpath(dir);
  if (ctx.visited.has(real)) return; // already traversed (symlink cycle / alias)
  ctx.visited.add(real);

  let entries: string[];
  try {
    entries = readdirSync(dir);
  } catch {
    ctx.errors.push({ harness, path: dir, reason: 'directory not readable' });
    return;
  }

  for (const entry of entries) {
    const child = join(dir, entry);
    if (!isDir(child)) continue;
    if (existsSync(join(child, 'SKILL.md'))) {
      ctx.skills.push({
        harness,
        path: child,
        realpath: safeRealpath(child),
        metadata: readSkillMetadata(child),
      });
      // do not recurse into a skill's own subtree
    } else {
      walk(harness, child, depth + 1, ctx);
    }
  }
}

/**
 * Recursively discover skills under each configured harness root. Symlinked roots
 * (Claude/Codex → canonical) resolve to the same realpath so they can be collapsed
 * downstream. Symlink cycles are bounded by a visited-realpath set + depth cap.
 * Missing roots are skipped; a root that exists but is not a directory, or an
 * unreadable subtree, is surfaced via `errors`.
 */
export function scanSkillRoots(roots: SkillRoots): ScanResult {
  const skills: RawSkill[] = [];
  const errors: ScanError[] = [];
  for (const harness of HARNESS_IDS) {
    const root = roots[harness];
    if (!root || !existsSync(root)) continue; // missing — reported by rootStatuses
    if (!isDir(root)) {
      errors.push({ harness, path: root, reason: 'root is not a directory' });
      continue;
    }
    walk(harness, root, 0, { skills, errors, visited: new Set<string>() });
  }
  return { skills, errors };
}
