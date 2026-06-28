import { describe, it, expect } from 'vitest';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeSkillFixture } from './helpers/skillFixtures';
import { scanSkillRoots } from '../src/server/skills/scanSkillRoots';
import { buildSkillsInventory } from '../src/server/skills/buildSkillsInventory';
import { collapseByRealpath } from '../src/server/skills/identity';
import type { RawSkill } from '../src/server/skills/scanSkillRoots';

describe('scanner robustness', () => {
  it('terminates on a symlink cycle instead of recursing forever', () => {
    const fx = makeSkillFixture({ withCycle: true });
    try {
      let result: ReturnType<typeof scanSkillRoots> | undefined;
      expect(() => {
        result = scanSkillRoots(fx.roots);
      }).not.toThrow();
      expect(result?.skills.some((s) => s.metadata.name === 'tenx')).toBe(true);
    } finally {
      fx.cleanup();
    }
  });

  it('does not recurse into a skill subtree', () => {
    const fx = makeSkillFixture({ nestedInsideSkill: true });
    try {
      const names = scanSkillRoots(fx.roots).skills.map((s) => s.metadata.name);
      expect(names).not.toContain('inner-should-not-appear');
    } finally {
      fx.cleanup();
    }
  });

  it('reports a non-directory root as error (not missing)', () => {
    const base = mkdtempSync(join(tmpdir(), 'hm-file-root-'));
    const fileRoot = join(base, 'a-file');
    writeFileSync(fileRoot, 'not a dir');
    try {
      const inv = buildSkillsInventory(
        { claude: fileRoot, codex: join(base, 'nope'), hermes: join(base, 'nope2') },
        { now: 1 },
      );
      expect(inv.roots.find((r) => r.harness === 'claude')?.status).toBe('error');
      expect(inv.roots.find((r) => r.harness === 'codex')?.status).toBe('missing');
    } finally {
      rmSync(base, { recursive: true, force: true });
    }
  });
});

describe('inventory edge cases', () => {
  it('canonicalOnly when only the Claude root is linked', () => {
    const fx = makeSkillFixture({ linkRoots: ['claude'] });
    try {
      const inv = buildSkillsInventory(fx.roots, { now: 1 });
      const tenx = inv.skills.find((s) => s.name === 'tenx');
      expect(tenx?.partition).toBe('canonicalOnly');
      expect(tenx?.harnesses).toEqual(['claude']);
      expect(inv.breakdown.partitions.canonicalOnly).toBeGreaterThan(0);
      expect(inv.roots.find((r) => r.harness === 'codex')?.status).toBe('missing');
    } finally {
      fx.cleanup();
    }
  });

  it('all-missing roots yield a valid empty skills.v1 inventory', () => {
    const inv = buildSkillsInventory(
      { claude: '/nope/a', codex: '/nope/b', hermes: '/nope/c' },
      { now: 7 },
    );
    expect(inv.skills).toEqual([]);
    expect(inv.breakdown.totalLogicalSkills).toBe(0);
    expect(inv.breakdown.partitions).toEqual({ shared: 0, hermesOnly: 0, canonicalOnly: 0, other: 0 });
    expect(inv.breakdown.perHarnessCount).toEqual({ claude: 0, codex: 0, hermes: 0 });
    expect(inv.roots.map((r) => r.status)).toEqual(['missing', 'missing', 'missing']);
    expect(inv.generatedAtMs).toBe(7);
  });
});

describe('collapseByRealpath partition + sources', () => {
  const raw = (harness: RawSkill['harness'], path: string, realpath: string): RawSkill => ({
    harness,
    path,
    realpath,
    metadata: { name: 'x', status: 'ok' },
  });

  it('treats any multi-harness realpath as shared (not other)', () => {
    const skills = collapseByRealpath([raw('claude', '/c/x', '/real/x'), raw('hermes', '/h/x', '/real/x')]);
    expect(skills).toHaveLength(1);
    expect(skills[0]?.shared).toBe(true);
    expect(skills[0]?.partition).toBe('shared');
  });

  it('keeps every source path that resolves to the same realpath', () => {
    const skills = collapseByRealpath([raw('claude', '/c/x1', '/real/x'), raw('claude', '/c/x2', '/real/x')]);
    expect(skills[0]?.sources).toHaveLength(2);
  });
});
