import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { makeSkillFixture, type Fixture } from './helpers/skillFixtures';
import { scanSkillRoots } from '../src/server/skills/scanSkillRoots';

let fx: Fixture;
beforeAll(() => {
  fx = makeSkillFixture();
});
afterAll(() => fx.cleanup());

describe('scanSkillRoots', () => {
  it('finds skills recursively, including nested learned/ and dot-dir skills', () => {
    const names = scanSkillRoots(fx.roots)
      .skills.filter((r) => r.harness === 'claude')
      .map((r) => r.metadata.name);
    expect(names).toContain('tenx');
    expect(names).toContain('nested-skill');
    expect(names).toContain('sys-skill');
  });

  it('skips loose non-skill files', () => {
    const { skills } = scanSkillRoots(fx.roots);
    expect(skills.some((r) => r.path.endsWith('notes.md'))).toBe(false);
  });

  it('emits one source per symlinked root, with the same realpath', () => {
    const { skills } = scanSkillRoots(fx.roots);
    const claude = skills.find((r) => r.harness === 'claude' && r.metadata.name === 'tenx');
    const codex = skills.find((r) => r.harness === 'codex' && r.metadata.name === 'tenx');
    expect(claude).toBeDefined();
    expect(codex).toBeDefined();
    expect(claude?.realpath).toBe(codex?.realpath);
  });

  it('finds hermes skills in its own directory', () => {
    const names = scanSkillRoots(fx.roots)
      .skills.filter((r) => r.harness === 'hermes')
      .map((r) => r.metadata.name)
      .sort();
    expect(names).toEqual(['durable-objects', 'wrangler']);
  });

  it('reports malformed frontmatter via metadata.status', () => {
    const broken = scanSkillRoots(fx.roots).skills.find((r) => r.path.endsWith('broken'));
    expect(broken?.metadata.status).toBe('malformed');
    expect(broken?.metadata.name).toBe('broken');
  });
});
