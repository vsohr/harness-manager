/**
 * The `skills.v1` contract: the stable shape served at GET /api/skills and bound to
 * by the UI. Frozen in Task 1 — do not break without bumping API_VERSION.
 */

export const API_VERSION = 'skills.v1' as const;
export const HARNESS_IDS = ['claude', 'codex', 'hermes'] as const;
export type HarnessId = (typeof HARNESS_IDS)[number];

/** Whether a skill's SKILL.md frontmatter parsed cleanly. */
export type MetadataStatus = 'ok' | 'fallback-name' | 'malformed';

/** Which library a logical skill belongs to. */
export type Library = 'canonical' | 'hermes' | 'other';

/**
 * Disjoint partitions:
 * - `shared`        one realpath referenced by >1 harness (today Claude+Codex)
 * - `hermesOnly`    present only under Hermes
 * - `canonicalOnly` present only under Claude or only under Codex (e.g. symlink broke)
 * - `other`         unexpected/future
 */
export type Partition = 'shared' | 'hermesOnly' | 'canonicalOnly' | 'other';

/** One on-disk location backing a logical skill. */
export interface SkillSource {
  harness: HarnessId;
  /** Path as configured (may contain `~`). */
  path: string;
  /** Resolved real path — the identity key. */
  realpath: string;
}

/** A logical skill: one or more sources collapsed by realpath. */
export interface Skill {
  /** `skill_<sha256(realpath)>` */
  id: string;
  name: string;
  description?: string;
  metadataStatus: MetadataStatus;
  library: Library;
  partition: Partition;
  /** True when `sources` span more than one harness via the same realpath. */
  shared: boolean;
  harnesses: HarnessId[];
  sources: SkillSource[];
}

/** Status of a configured harness skills root. */
export interface RootStatus {
  harness: HarnessId;
  path: string;
  realpath?: string;
  status: 'ok' | 'missing' | 'error';
}

export interface Breakdown {
  totalLogicalSkills: number;
  perHarnessCount: Record<HarnessId, number>;
  partitions: Record<Partition, number>;
}

/** A non-fatal observation surfaced to the user (e.g. malformed frontmatter). */
export interface Diagnostic {
  code: string;
  message: string;
  /** Logical skill ids this diagnostic refers to, if any. */
  skillIds?: string[];
}

/** The full `skills.v1` response. */
export interface SkillsInventory {
  apiVersion: typeof API_VERSION;
  generatedAtMs: number;
  roots: RootStatus[];
  skills: Skill[];
  breakdown: Breakdown;
  diagnostics: Diagnostic[];
}
