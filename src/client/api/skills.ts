import type { SkillsInventory } from '../../shared/skillsContract';

/** Fetch the read-only skills inventory from the local server. */
export async function fetchSkills(): Promise<SkillsInventory> {
  const res = await fetch('/api/skills');
  if (!res.ok) throw new Error(`/api/skills responded ${res.status}`);
  return (await res.json()) as SkillsInventory;
}
