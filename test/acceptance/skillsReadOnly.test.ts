import { describe, it, expect } from 'vitest';
import { readdirSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { makeSkillFixture } from '../helpers/skillFixtures';
import { buildSkillsInventory } from '../../src/server/skills/buildSkillsInventory';
import { buildApp } from '../../src/server/app';

/** mtime + content hash of every REAL file under `dir` (symlinks skipped). */
function snapshot(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  const walk = (d: string): void => {
    for (const entry of readdirSync(d)) {
      const p = join(d, entry);
      const st = lstatSync(p); // lstat: do not follow symlinks
      if (st.isDirectory()) walk(p);
      else if (st.isFile()) {
        out.set(p, `${st.mtimeMs}:${createHash('sha256').update(readFileSync(p)).digest('hex')}`);
      }
    }
  };
  walk(dir);
  return out;
}

describe('v0 acceptance', () => {
  it('is strictly read-only: scanning + serving never modifies a fixture file', async () => {
    const fx = makeSkillFixture({ divergentName: 'dup' });
    try {
      const before = snapshot(fx.base);
      const app = buildApp({ getInventory: () => buildSkillsInventory(fx.roots, { now: 1 }) });
      await app.inject({ method: 'GET', url: '/api/skills' });
      await app.inject({ method: 'GET', url: '/api/skills' });
      await app.close();
      const after = snapshot(fx.base);
      expect(after.size).toBe(before.size);
      expect([...after.entries()]).toEqual([...before.entries()]);
    } finally {
      fx.cleanup();
    }
  });

  it('breakdown partitions sum to the logical-skill total', () => {
    const fx = makeSkillFixture({ divergentName: 'dup' });
    try {
      const inv = buildSkillsInventory(fx.roots, { now: 1 });
      const p = inv.breakdown.partitions;
      expect(p.shared + p.hermesOnly + p.canonicalOnly + p.other).toBe(inv.breakdown.totalLogicalSkills);
      expect(inv.breakdown.totalLogicalSkills).toBe(inv.skills.length);
      expect(inv.breakdown.perHarnessCount.claude).toBe(inv.breakdown.perHarnessCount.codex);
    } finally {
      fx.cleanup();
    }
  });
});
