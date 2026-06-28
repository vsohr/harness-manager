import { buildApp } from './app';
import { resolveSkillRoots } from './config/harnessPaths';
import { buildSkillsInventory } from './skills/buildSkillsInventory';

const HOST = '127.0.0.1'; // loopback only
const PORT = Number(process.env.HM_PORT ?? 5174);

const app = buildApp({
  getInventory: () => buildSkillsInventory(resolveSkillRoots()),
});

app
  .listen({ host: HOST, port: PORT })
  .then((address) => {
    console.log(`harness-manager skills inventory (read-only): ${address}`);
  })
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
