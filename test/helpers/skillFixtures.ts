import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { HarnessId } from '../../src/shared/skillsContract';
import type { SkillRoots } from '../../src/server/config/harnessPaths';

export interface Fixture {
  base: string;
  roots: SkillRoots;
  canonicalDir: string;
  hermesDir: string;
  cleanup: () => void;
}

export interface FixtureOptions {
  /** Also create a same-named skill in both canonical and hermes (divergent). */
  divergentName?: string;
  /** Which of claude/codex symlink canonical. Default both. Use ['claude'] for canonicalOnly. */
  linkRoots?: HarnessId[];
  /** Add a symlink cycle (a dir symlinking back to an ancestor) under canonical. */
  withCycle?: boolean;
  /** Add a nested SKILL.md INSIDE the tenx skill, to test non-recursion. */
  nestedInsideSkill?: boolean;
}

const fm = (name: string, desc?: string): string =>
  `---\nname: ${name}\n${desc ? `description: ${desc}\n` : ''}---\nbody\n`;

const writeSkill = (dir: string, body: string): void => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), body);
};

/**
 * Build a temp skill tree mirroring the real machine's shape (canonical dir with
 * nested/dot/malformed skills + a loose file; claude/codex symlinked to canonical;
 * hermes a separate disjoint dir). Options exercise edge cases.
 */
export function makeSkillFixture(opts: FixtureOptions = {}): Fixture {
  const base = mkdtempSync(join(tmpdir(), 'hm-fix-'));
  const canonicalDir = join(base, 'canonical');

  writeSkill(join(canonicalDir, 'tenx'), fm('tenx', 'Reframe before proposing'));
  writeSkill(join(canonicalDir, 'brainstorming'), fm('brainstorming', 'Refine ideas'));
  writeSkill(join(canonicalDir, 'learned', 'nested-skill'), fm('nested-skill', 'A nested learned skill'));
  writeSkill(join(canonicalDir, '.system', 'sys-skill'), fm('sys-skill'));
  writeSkill(join(canonicalDir, 'broken'), '---\nfoo: [1, 2\n---\nbody\n');
  writeFileSync(join(canonicalDir, 'notes.md'), '# loose notes, not a skill');

  if (opts.nestedInsideSkill) {
    writeSkill(join(canonicalDir, 'tenx', 'inner'), fm('inner-should-not-appear'));
  }
  if (opts.withCycle) {
    mkdirSync(join(canonicalDir, 'cyclic'), { recursive: true });
    symlinkSync(canonicalDir, join(canonicalDir, 'cyclic', 'loop'), 'dir'); // points at ancestor
  }

  const hermesDir = join(base, 'hermes-skills');
  writeSkill(join(hermesDir, 'wrangler'), fm('wrangler', 'Cloudflare Wrangler'));
  writeSkill(join(hermesDir, 'durable-objects'), fm('durable-objects', 'Durable Objects'));

  if (opts.divergentName) {
    writeSkill(join(canonicalDir, opts.divergentName), fm(opts.divergentName, 'canonical variant'));
    writeSkill(join(hermesDir, opts.divergentName), fm(opts.divergentName, 'hermes variant'));
  }

  const claudeRoot = join(base, 'claude-skills');
  const codexRoot = join(base, 'codex-skills');
  const link = opts.linkRoots ?? ['claude', 'codex'];
  if (link.includes('claude')) symlinkSync(canonicalDir, claudeRoot, 'dir');
  if (link.includes('codex')) symlinkSync(canonicalDir, codexRoot, 'dir');

  const roots: SkillRoots = { claude: claudeRoot, codex: codexRoot, hermes: hermesDir };
  return { base, roots, canonicalDir, hermesDir, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}
