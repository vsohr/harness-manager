import {
  type Breakdown,
  type HarnessId,
  type Partition,
  type Skill,
} from '../../shared/skillsContract';

/** Counts per partition and per harness, derived from the logical skills. */
export function computeBreakdown(skills: Skill[]): Breakdown {
  const partitions: Record<Partition, number> = { shared: 0, hermesOnly: 0, canonicalOnly: 0, other: 0 };
  const perHarnessCount: Record<HarnessId, number> = { claude: 0, codex: 0, hermes: 0 };
  for (const s of skills) {
    partitions[s.partition] += 1;
    for (const h of s.harnesses) perHarnessCount[h] += 1;
  }
  return { totalLogicalSkills: skills.length, perHarnessCount, partitions };
}
