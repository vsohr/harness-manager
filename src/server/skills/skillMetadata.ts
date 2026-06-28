import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { parse as parseYaml } from 'yaml';
import type { MetadataStatus } from '../../shared/skillsContract';

export interface SkillMetadata {
  name: string;
  description?: string;
  status: MetadataStatus;
}

/** Leading `---\n … \n---` frontmatter block at the very start of the file. */
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * Read a skill's name/description from its SKILL.md frontmatter. Resilient:
 * malformed or missing frontmatter never throws — the directory basename is used
 * as a fallback name and the failure is reported via `status`. Uses eemeli `yaml`
 * (the js-yaml advisory does not apply) with our own delimiter extraction.
 */
export function readSkillMetadata(skillDir: string): SkillMetadata {
  const fallbackName = basename(skillDir);

  let frontmatter: string | null;
  try {
    const raw = readFileSync(join(skillDir, 'SKILL.md'), 'utf8').replace(/^﻿/, '');
    frontmatter = FRONTMATTER.exec(raw)?.[1] ?? null;
  } catch {
    return { name: fallbackName, status: 'malformed' };
  }
  if (frontmatter === null) {
    return { name: fallbackName, status: 'fallback-name' };
  }

  let data: Record<string, unknown>;
  try {
    const parsed: unknown = parseYaml(frontmatter);
    data = parsed !== null && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return { name: fallbackName, status: 'malformed' };
  }

  const name =
    typeof data.name === 'string' && data.name.trim().length > 0 ? data.name.trim() : null;
  const trimmedDesc = typeof data.description === 'string' ? data.description.trim() : '';
  const description = trimmedDesc.length > 0 ? trimmedDesc : undefined;

  if (name === null) {
    return description !== undefined
      ? { name: fallbackName, description, status: 'fallback-name' }
      : { name: fallbackName, status: 'fallback-name' };
  }
  return description !== undefined ? { name, description, status: 'ok' } : { name, status: 'ok' };
}
