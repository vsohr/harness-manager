import Fastify, { type FastifyInstance } from 'fastify';
import { API_VERSION, type SkillsInventory } from '../shared/skillsContract';
import { registerSkillsRoutes } from './routes/skills';

export interface AppOptions {
  /** Supplies the current inventory per request (read-only). */
  getInventory: () => SkillsInventory;
}

/** Build the read-only Fastify app. No write routes exist. */
export function buildApp(opts: AppOptions): FastifyInstance {
  const app = Fastify({ logger: false });

  app.get('/api/status', async () => ({ ok: true, apiVersion: API_VERSION }));
  registerSkillsRoutes(app, opts.getInventory);

  return app;
}
