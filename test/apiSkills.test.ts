import { describe, it, expect } from 'vitest';
import { buildApp } from '../src/server/app';
import { API_VERSION, type SkillsInventory } from '../src/shared/skillsContract';

const sample: SkillsInventory = {
  apiVersion: API_VERSION,
  generatedAtMs: 42,
  roots: [],
  skills: [],
  breakdown: {
    totalLogicalSkills: 0,
    perHarnessCount: { claude: 0, codex: 0, hermes: 0 },
    partitions: { shared: 0, hermesOnly: 0, canonicalOnly: 0, other: 0 },
  },
  diagnostics: [],
};

describe('skills API', () => {
  it('GET /api/skills returns the skills.v1 inventory with no-store', async () => {
    const app = buildApp({ getInventory: () => sample });
    const res = await app.inject({ method: 'GET', url: '/api/skills' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-store');
    const body = res.json();
    expect(body.apiVersion).toBe('skills.v1');
    expect(body).toHaveProperty('skills');
    expect(body).toHaveProperty('breakdown');
    expect(body).toHaveProperty('diagnostics');
    await app.close();
  });

  it('GET /api/status returns ok + version', async () => {
    const app = buildApp({ getInventory: () => sample });
    const res = await app.inject({ method: 'GET', url: '/api/status' });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true, apiVersion: 'skills.v1' });
    await app.close();
  });
});
