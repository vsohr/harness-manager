import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SkillRoots } from '../../src/server/config/harnessPaths';

export interface Fixture {
  base: string;
  roots: SkillRoots;
  canonicalDir: string;
  hermesDir: string;
  cleanup: () => void;
}

const fm = (name: string, desc?: string): string =>
  `---\nname: ${name}\n${desc ? `description: ${desc}\n` : ''}---\nbody\n`;

const writeSkill = (dir: string, body: string): void => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), body);
};

/**
 * Build a temp skill tree mirroring the real machine's shape:
 * - a canonical dir (top-level skills + a nested `learned/` skill + a `.system/` skill
 *   + a malformed-frontmatter skill + a loose non-skill file)
 * - claude & codex roots SYMLINKED to canonical (shared identity)
 * - a hermes dir with its own, disjoint skills
 * Pass `divergentName` to also create a same-named skill in both canonical and hermes.
 */
export function makeSkillFixture(opts: { divergentName?: string } = {}): Fixture {
  const base = mkdtempSync(join(tmpdir(), 'hm-fix-'));
  const canonicalDir = join(base, 'canonical');

  writeSkill(join(canonicalDir, 'tenx'), fm('tenx', 'Reframe before proposing'));
  writeSkill(join(canonicalDir, 'brainstorming'), fm('brainstorming', 'Refine ideas'));
  writeSkill(join(canonicalDir, 'learned', 'nested-skill'), fm('nested-skill', 'A nested learned skill'));
  writeSkill(join(canonicalDir, '.system', 'sys-skill'), fm('sys-skill'));
  writeSkill(join(canonicalDir, 'broken'), '---\nfoo: [1, 2\n---\nbody\n'); // malformed YAML
  writeFileSync(join(canonicalDir, 'notes.md'), '# loose notes, not a skill');

  const hermesDir = join(base, 'hermes-skills');
  writeSkill(join(hermesDir, 'wrangler'), fm('wrangler', 'Cloudflare Wrangler'));
  writeSkill(join(hermesDir, 'durable-objects'), fm('durable-objects', 'Durable Objects'));

  if (opts.divergentName) {
    writeSkill(join(canonicalDir, opts.divergentName), fm(opts.divergentName, 'canonical variant'));
    writeSkill(join(hermesDir, opts.divergentName), fm(opts.divergentName, 'hermes variant'));
  }

  const claudeRoot = join(base, 'claude-skills');
  const codexRoot = join(base, 'codex-skills');
  symlinkSync(canonicalDir, claudeRoot, 'dir');
  symlinkSync(canonicalDir, codexRoot, 'dir');

  const roots: SkillRoots = { claude: claudeRoot, codex: codexRoot, hermes: hermesDir };
  return { base, roots, canonicalDir, hermesDir, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}
