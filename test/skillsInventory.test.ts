import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createHash } from 'node:crypto';
import { makeSkillFixture, type Fixture } from './helpers/skillFixtures';
import { buildSkillsInventory } from '../src/server/skills/buildSkillsInventory';

describe('buildSkillsInventory', () => {
  let fx: Fixture;
  beforeAll(() => {
    fx = makeSkillFixture({ divergentName: 'dup' });
  });
  afterAll(() => fx.cleanup());

  it('collapses symlinked Claude+Codex skills into one shared logical skill', () => {
    const inv = buildSkillsInventory(fx.roots, { now: 123 });
    const tenx = inv.skills.find((s) => s.name === 'tenx');
    expect(tenx).toBeDefined();
    expect(tenx?.sources).toHaveLength(2);
    expect(tenx?.shared).toBe(true);
    expect(tenx?.harnesses).toEqual(['claude', 'codex']);
    expect(tenx?.partition).toBe('shared');
    expect(tenx?.library).toBe('canonical');
    const expectedId = 'skill_' + createHash('sha256').update(tenx!.sources[0]!.realpath).digest('hex');
    expect(tenx?.id).toBe(expectedId);
  });

  it('lists hermes skills separately as hermesOnly', () => {
    const inv = buildSkillsInventory(fx.roots, { now: 123 });
    const w = inv.skills.find((s) => s.name === 'wrangler');
    expect(w?.partition).toBe('hermesOnly');
    expect(w?.library).toBe('hermes');
    expect(w?.harnesses).toEqual(['hermes']);
  });

  it('does not merge same-named skills at different realpaths; raises DIVERGENT_NAME', () => {
    const inv = buildSkillsInventory(fx.roots, { now: 123 });
    const dups = inv.skills.filter((s) => s.name === 'dup');
    expect(dups).toHaveLength(2);
    const diag = inv.diagnostics.find((d) => d.code === 'DIVERGENT_NAME');
    expect(diag?.skillIds).toEqual(expect.arrayContaining(dups.map((s) => s.id)));
  });

  it('computes a self-consistent breakdown', () => {
    const inv = buildSkillsInventory(fx.roots, { now: 123 });
    const p = inv.breakdown.partitions;
    expect(p.shared + p.hermesOnly + p.canonicalOnly + p.other).toBe(inv.breakdown.totalLogicalSkills);
    expect(inv.breakdown.perHarnessCount.claude).toBe(inv.breakdown.perHarnessCount.codex);
    expect(inv.generatedAtMs).toBe(123);
  });

  it('reports malformed frontmatter as a diagnostic', () => {
    const inv = buildSkillsInventory(fx.roots, { now: 123 });
    expect(inv.diagnostics.some((d) => d.code === 'MALFORMED_FRONTMATTER')).toBe(true);
  });
});
