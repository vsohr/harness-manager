import type { FastifyInstance } from 'fastify';
import type { SkillsInventory } from '../../shared/skillsContract';

/** Register the read-only skills inventory route. */
export function registerSkillsRoutes(
  app: FastifyInstance,
  getInventory: () => SkillsInventory,
): void {
  app.get('/api/skills', async (_request, reply) => {
    reply.header('cache-control', 'no-store');
    return getInventory();
  });
}
