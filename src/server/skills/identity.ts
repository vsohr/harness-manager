import { createHash } from 'node:crypto';
import {
  HARNESS_IDS,
  type HarnessId,
  type Library,
  type Partition,
  type Skill,
  type SkillSource,
} from '../../shared/skillsContract';
import type { RawSkill } from './scanSkillRoots';

function libraryFor(harnesses: HarnessId[]): Library {
  if (harnesses.includes('claude') || harnesses.includes('codex')) return 'canonical';
  if (harnesses.includes('hermes')) return 'hermes';
  return 'other';
}

function partitionFor(harnesses: Set<HarnessId>): Partition {
  if (harnesses.size > 1) return 'shared'; // one realpath referenced by >1 harness
  if (harnesses.has('hermes')) return 'hermesOnly';
  if (harnesses.has('claude') || harnesses.has('codex')) return 'canonicalOnly';
  return 'other';
}

/**
 * Collapse raw skills into logical skills by `realpath`: items sharing a realpath are
 * the same physical skill (e.g. Claude+Codex symlinked to canonical). Same name at a
 * different realpath stays separate (handled as DIVERGENT_NAME downstream).
 */
export function collapseByRealpath(raw: RawSkill[]): Skill[] {
  const groups = new Map<string, RawSkill[]>();
  for (const r of raw) {
    const arr = groups.get(r.realpath);
    if (arr) arr.push(r);
    else groups.set(r.realpath, [r]);
  }

  const skills: Skill[] = [];
  for (const [realpath, items] of groups) {
    const present = new Set(items.map((i) => i.harness));
    const harnesses = HARNESS_IDS.filter((h) => present.has(h));
    // one source per raw item (keep every on-disk path), ordered by harness then path
    const sources: SkillSource[] = items
      .map((i) => ({ harness: i.harness, path: i.path, realpath: i.realpath }))
      .sort(
        (a, b) =>
          HARNESS_IDS.indexOf(a.harness) - HARNESS_IDS.indexOf(b.harness) ||
          a.path.localeCompare(b.path),
      );
    const best = items.find((i) => i.metadata.status === 'ok') ?? items[0]!;
    const id = 'skill_' + createHash('sha256').update(realpath).digest('hex');

    const skill: Skill = {
      id,
      name: best.metadata.name,
      metadataStatus: best.metadata.status,
      library: libraryFor(harnesses),
      partition: partitionFor(present),
      shared: harnesses.length > 1,
      harnesses,
      sources,
    };
    if (best.metadata.description !== undefined) skill.description = best.metadata.description;
    skills.push(skill);
  }

  skills.sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  return skills;
}
