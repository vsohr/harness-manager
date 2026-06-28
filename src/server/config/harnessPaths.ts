import { homedir } from 'node:os';
import { join } from 'node:path';
import { HARNESS_IDS, type HarnessId } from '../../shared/skillsContract';

export type SkillRoots = Record<HarnessId, string>;

interface ResolveOptions {
  /** Home directory to resolve default roots against. Defaults to os.homedir(). */
  home?: string;
  /** Environment to read per-harness overrides from. Defaults to process.env. */
  env?: Record<string, string | undefined>;
}

const DEFAULT_SUBPATH: Record<HarnessId, string> = {
  claude: '.claude/skills',
  codex: '.codex/skills',
  hermes: '.hermes/skills',
};

const ENV_OVERRIDE: Record<HarnessId, string> = {
  claude: 'HM_CLAUDE_SKILLS',
  codex: 'HM_CODEX_SKILLS',
  hermes: 'HM_HERMES_SKILLS',
};

/**
 * Resolve each harness's skills root. Defaults derive from `home`; a per-harness
 * env override (HM_<HARNESS>_SKILLS) wins. Paths are configuration — never
 * hard-coded to a specific user.
 */
export function resolveSkillRoots(options: ResolveOptions = {}): SkillRoots {
  const home = options.home ?? homedir();
  const env = options.env ?? process.env;
  const roots = {} as SkillRoots;
  for (const harness of HARNESS_IDS) {
    const override = env[ENV_OVERRIDE[harness]];
    roots[harness] = override && override.length > 0 ? override : join(home, DEFAULT_SUBPATH[harness]);
  }
  return roots;
}
