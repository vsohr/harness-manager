import { describe, it, expect } from 'vitest';
import { API_VERSION, HARNESS_IDS } from '../src/shared/skillsContract';

describe('skills.v1 contract', () => {
  it('exposes the API version', () => {
    expect(API_VERSION).toBe('skills.v1');
  });

  it('exposes the three harness ids in order', () => {
    expect(HARNESS_IDS).toEqual(['claude', 'codex', 'hermes']);
  });
});
