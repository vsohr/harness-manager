import { useEffect, useState } from 'react';
import type { SkillsInventory } from '../shared/skillsContract';
import { fetchSkills } from './api/skills';

export interface AppProps {
  /** Injectable loader (defaults to the real /api/skills fetch) — keeps tests hermetic. */
  loader?: () => Promise<SkillsInventory>;
}

/**
 * Placeholder seam: fetches the read-only inventory and renders a bare list.
 * Intentionally minimal — the reviewed control-plane design (docs/design/) is ported
 * on top of this same `skills.v1` contract in a follow-up.
 */
export function App({ loader = fetchSkills }: AppProps): React.JSX.Element {
  const [inventory, setInventory] = useState<SkillsInventory | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loader()
      .then((inv) => {
        if (active) setInventory(inv);
      })
      .catch((e: unknown) => {
        if (active) setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      active = false;
    };
  }, [loader]);

  if (error) return <p role="alert">Failed to load skills: {error}</p>;
  if (!inventory) return <p>Loading skills…</p>;

  return (
    <main>
      <h1>harness-manager · skills</h1>
      <p>{inventory.breakdown.totalLogicalSkills} logical skills</p>
      <ul>
        {inventory.skills.map((s) => (
          <li key={s.id}>
            <code>{s.name}</code> — {s.harnesses.join(', ')} ({s.partition})
          </li>
        ))}
      </ul>
    </main>
  );
}
