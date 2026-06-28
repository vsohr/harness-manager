import { describe, it, expect } from 'vitest';
import { resolveSkillRoots } from '../src/server/config/harnessPaths';

describe('resolveSkillRoots', () => {
  it('derives the three roots from a given home', () => {
    expect(resolveSkillRoots({ home: '/tmp/fh', env: {} })).toEqual({
      claude: '/tmp/fh/.claude/skills',
      codex: '/tmp/fh/.codex/skills',
      hermes: '/tmp/fh/.hermes/skills',
    });
  });

  it('lets env vars override a single harness root', () => {
    const r = resolveSkillRoots({ home: '/tmp/fh', env: { HM_HERMES_SKILLS: '/custom/h' } });
    expect(r.hermes).toBe('/custom/h');
    expect(r.claude).toBe('/tmp/fh/.claude/skills');
  });

  it('ignores an empty-string env override and uses the default', () => {
    const r = resolveSkillRoots({ home: '/tmp/fh', env: { HM_HERMES_SKILLS: '' } });
    expect(r.hermes).toBe('/tmp/fh/.hermes/skills');
  });

  it('hard-codes no user-specific path', () => {
    const r = resolveSkillRoots({ home: '/tmp/fh', env: {} });
    expect(JSON.stringify(r)).not.toContain('/home/');
  });
});
