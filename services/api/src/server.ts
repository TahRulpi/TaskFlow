import Anthropic from '@anthropic-ai/sdk';
import { HttpAnalyticsClient } from './clients/AnalyticsClient.js';
import { ClaudeQuestPlanner } from './clients/QuestPlanner.js';
import { config } from './config.js';
import { buildContainer } from './container.js';
import { createPool, migrate } from './db.js';
import { createApp } from './http/app.js';
import { createInMemoryRepositories } from './repositories/memory/index.js';
import {
  PgPlayerRepository,
  PgProjectRepository,
  PgShopRepository,
  PgTaskRepository,
  PgUserRepository,
} from './repositories/postgres/index.js';

async function createRepositories() {
  // With no database configured, local dev runs in memory: no Postgres needed.
  if (config.storage === 'memory') {
    console.log('Using in-memory storage (data is lost on restart). Set DATABASE_URL to use Postgres.');
    return { ...createInMemoryRepositories(), close: async () => {} };
  }
  const pool = createPool(config.databaseUrl);
  await migrate(pool);
  return {
    users: new PgUserRepository(pool),
    projects: new PgProjectRepository(pool),
    tasks: new PgTaskRepository(pool),
    player: new PgPlayerRepository(pool),
    shop: new PgShopRepository(pool),
    close: () => pool.end(),
  };
}

async function main() {
  const repos = await createRepositories();

  const container = buildContainer({
    users: repos.users,
    projects: repos.projects,
    tasks: repos.tasks,
    player: repos.player,
    shop: repos.shop,
    aiPlanner: config.anthropicApiKey
      ? new ClaudeQuestPlanner(new Anthropic({ apiKey: config.anthropicApiKey }), config.aiModel)
      : null,
    analytics: new HttpAnalyticsClient(config.analyticsUrl, config.analyticsTimeoutMs),
    jwtSecret: config.jwtSecret,
    jwtExpiresIn: config.jwtExpiresIn,
  });

  const app = createApp(container, { corsOrigins: config.corsOrigins, trustProxy: config.trustProxy });
  const server = app.listen(config.port, () => {
    console.log(`TaskFlow API on http://localhost:${config.port} (GraphQL at /graphql)`);
    console.log(`Allowed browser origins: ${config.corsOrigins.join(', ')}`);
    console.log(`Analytics service: ${config.analyticsUrl}`);
    console.log(`AI Quest Helper: ${config.anthropicApiKey ? `on (${config.aiModel})` : 'built-in planner only (set ANTHROPIC_API_KEY to use Claude)'}`);
  });

  const shutdown = () => {
    server.close(() => void repos.close().then(() => process.exit(0)));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((error) => {
  console.error('Failed to start:', error);
  process.exit(1);
});
