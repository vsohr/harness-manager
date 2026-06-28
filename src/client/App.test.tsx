// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { App } from './App';
import { API_VERSION, type SkillsInventory } from '../shared/skillsContract';

const inv: SkillsInventory = {
  apiVersion: API_VERSION,
  generatedAtMs: 1,
  roots: [],
  skills: [
    {
      id: 'skill_1',
      name: 'tenx',
      metadataStatus: 'ok',
      library: 'canonical',
      partition: 'shared',
      shared: true,
      harnesses: ['claude', 'codex'],
      sources: [],
    },
  ],
  breakdown: {
    totalLogicalSkills: 1,
    perHarnessCount: { claude: 1, codex: 1, hermes: 0 },
    partitions: { shared: 1, hermesOnly: 0, canonicalOnly: 0, other: 0 },
  },
  diagnostics: [],
};

describe('App (placeholder seam)', () => {
  it('renders the logical-skill count and a skill row from the injected loader', async () => {
    render(<App loader={async () => inv} />);
    expect(await screen.findByText(/1 logical skills/)).toBeTruthy();
    expect(await screen.findByText(/tenx/)).toBeTruthy();
  });
});
