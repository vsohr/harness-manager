import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSkillMetadata } from '../src/server/skills/skillMetadata';

let base: string;
const make = (name: string, content: string): string => {
  const dir = join(base, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), content);
  return dir;
};

beforeAll(() => {
  base = mkdtempSync(join(tmpdir(), 'hm-meta-'));
});
afterAll(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('readSkillMetadata', () => {
  it('parses valid frontmatter', () => {
    const dir = make('tenx', '---\nname: tenx\ndescription: Reframe before proposing\n---\nbody');
    expect(readSkillMetadata(dir)).toEqual({
      name: 'tenx',
      description: 'Reframe before proposing',
      status: 'ok',
    });
  });

  it('parses CRLF frontmatter', () => {
    const dir = make('crlf', '---\r\nname: crlf\r\ndescription: windows lines\r\n---\r\nbody');
    expect(readSkillMetadata(dir)).toEqual({ name: 'crlf', description: 'windows lines', status: 'ok' });
  });

  it('parses frontmatter behind a UTF-8 BOM', () => {
    const dir = make('bom', '﻿---\nname: bom\n---\nbody');
    expect(readSkillMetadata(dir)).toEqual({ name: 'bom', status: 'ok' });
  });

  it('omits a whitespace-only description', () => {
    const dir = make('ws', '---\nname: ws\ndescription: "   "\n---\n');
    expect(readSkillMetadata(dir)).toEqual({ name: 'ws', status: 'ok' });
  });

  it('falls back to the directory basename when frontmatter is missing', () => {
    const dir = make('no-front', '# just markdown, no frontmatter');
    expect(readSkillMetadata(dir)).toEqual({ name: 'no-front', status: 'fallback-name' });
  });

  it('marks malformed YAML and falls back to basename (never throws)', () => {
    const dir = make('bad-yaml', '---\nfoo: [1, 2\n---\nbody');
    const m = readSkillMetadata(dir);
    expect(m.status).toBe('malformed');
    expect(m.name).toBe('bad-yaml');
  });

  it('treats a non-string name as missing', () => {
    const dir = make('numeric', '---\nname: 123\n---\n');
    expect(readSkillMetadata(dir)).toEqual({ name: 'numeric', status: 'fallback-name' });
  });
});
