import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import matter from 'gray-matter';
import type { MetadataStatus } from '../../shared/skillsContract';

export interface SkillMetadata {
  name: string;
  description?: string;
  status: MetadataStatus;
}

/**
 * Read a skill's name/description from its SKILL.md frontmatter. Resilient:
 * malformed or missing frontmatter never throws — the directory basename is used
 * as a fallback name and the failure is reported via `status`.
 */
export function readSkillMetadata(skillDir: string): SkillMetadata {
  const fallbackName = basename(skillDir);
  let data: Record<string, unknown>;
  try {
    const raw = readFileSync(join(skillDir, 'SKILL.md'), 'utf8');
    data = matter(raw).data as Record<string, unknown>;
  } catch {
    return { name: fallbackName, status: 'malformed' };
  }

  const name =
    typeof data.name === 'string' && data.name.trim().length > 0 ? data.name.trim() : null;
  const description = typeof data.description === 'string' ? data.description.trim() : undefined;

  if (name === null) {
    return description !== undefined
      ? { name: fallbackName, description, status: 'fallback-name' }
      : { name: fallbackName, status: 'fallback-name' };
  }
  return description !== undefined ? { name, description, status: 'ok' } : { name, status: 'ok' };
}
