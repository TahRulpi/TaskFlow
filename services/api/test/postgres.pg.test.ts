/**
 * Runs the real PostgreSQL repositories against a real (embedded) Postgres
 * server, so the SQL itself is tested, not just the in-memory stand-ins.
 * Slower than the other tests, so it has its own script: npm run test:pg
 */
import EmbeddedPostgres from 'embedded-postgres';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildContainer } from '../src/container.js';
import { createPool, migrate } from '../src/db.js';
import { createApp } from '../src/http/app.js';
import {
  PgPlayerRepository,
  PgProjectRepository,
  PgShopRepository,
  PgTaskRepository,
  PgUserRepository,
} from '../src/repositories/postgres/index.js';

const PORT = 54329;
const dataDir = mkdtempSync(join(tmpdir(), 'taskflow-pg-'));
const server = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'postgres',
  password: 'postgres',
  port: PORT,
  persistent: false,
  onLog: () => {},
});
let pool: ReturnType<typeof createPool>;
let app: ReturnType<typeof createApp>;

beforeAll(async () => {
  await server.initialise();
  await server.start();
  await server.createDatabase('taskflow_test');
  pool = createPool(`postgres://postgres:postgres@localhost:${PORT}/taskflow_test`);
  await migrate(pool);
  await migrate(pool); // a second run must be a no-op: every start-up runs migrations
  app = createApp(
    buildContainer({
      users: new PgUserRepository(pool),
      projects: new PgProjectRepository(pool),
      tasks: new PgTaskRepository(pool),
      player: new PgPlayerRepository(pool),
      shop: new PgShopRepository(pool),
      analytics: { computeInsights: async () => { throw new Error('offline in this test'); } },
      jwtSecret: 'test-secret',
    }),
    { rateLimit: false },
  );
}, 120_000);

afterAll(async () => {
  await pool?.end();
  await server.stop();
  rmSync(dataDir, { recursive: true, force: true });
});

describe('PostgreSQL repositories', () => {
  it('runs the whole flow: auth, projects, tasks, XP, badges, cascade delete', async () => {
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ email: 'pg@example.com', name: 'Pg', password: 'correct-horse' });
    expect(reg.status).toBe(201);
    const auth = { Authorization: `Bearer ${reg.body.token}` };

    const dup = await request(app)
      .post('/api/auth/register')
      .send({ email: 'pg@example.com', name: 'Pg', password: 'correct-horse' });
    expect(dup.status).toBe(409);

    const project = await request(app).post('/api/projects').set(auth).send({ name: 'Real DB', description: 'x' });
    expect(project.status).toBe(201);
    const pid = project.body.id;

    const patched = await request(app).patch(`/api/projects/${pid}`).set(auth).send({ name: 'Renamed' });
    expect(patched.body.name).toBe('Renamed');

    const task = await request(app)
      .post(`/api/projects/${pid}/tasks`)
      .set(auth)
      .send({ title: 'Ship it', priority: 'high', dueDate: '2030-05-01' });
    expect(task.status).toBe(201);
    expect(task.body.dueDate).toBe('2030-05-01'); // DATE comes back as a plain string, no timezone shift

    const done = await request(app).patch(`/api/tasks/${task.body.id}`).set(auth).send({ status: 'done' });
    expect(done.body.status).toBe('done');
    expect(done.body.reward).toMatchObject({ xpGained: 50, totalXp: 50 });
    expect(done.body.reward.newBadges.map((b: { id: string }) => b.id)).toEqual(['first-quest']);

    // ON CONFLICT (task_id) DO NOTHING: no second payout
    await request(app).patch(`/api/tasks/${task.body.id}`).set(auth).send({ status: 'todo' });
    const again = await request(app).patch(`/api/tasks/${task.body.id}`).set(auth).send({ status: 'done' });
    expect(again.body.reward).toBeNull();

    const filtered = await request(app).get(`/api/projects/${pid}/tasks?status=done`).set(auth);
    expect(filtered.body).toHaveLength(1);

    const gql = await request(app)
      .post('/graphql')
      .set(auth)
      .send({ query: '{ projects { name taskCount } player { totalXp questsCompleted badges { id earnedAt } } }' });
    expect(gql.body.errors).toBeUndefined();
    expect(gql.body.data.projects).toEqual([{ name: 'Renamed', taskCount: 1 }]);
    expect(gql.body.data.player).toMatchObject({ totalXp: 50, questsCompleted: 1 });

    expect((await request(app).delete(`/api/projects/${pid}`).set(auth)).status).toBe(204);
    const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM tasks');
    expect(rows[0].n).toBe(0); // ON DELETE CASCADE removed the tasks

    // XP stays after the project is gone (task_id / project_id are SET NULL)
    const profile = await request(app).get('/api/player').set(auth);
    expect(profile.body.totalXp).toBe(50);

    // Shop: 50 coins can't buy a 100-coin item.
    const tooPricey = await request(app).post('/api/shop/buy').set(auth).send({ itemId: 'frame-hearts' });
    expect(tooPricey.body.error.code).toBe('INSUFFICIENT_COINS');
    await pool.query(
      "INSERT INTO xp_events (user_id, priority, on_time, amount) SELECT id, 'high', true, 100 FROM users WHERE email = 'pg@example.com'",
    ); // 150 coins now. Two purchases race for them; the advisory lock lets only one win.
    const race = await Promise.all([
      request(app).post('/api/shop/buy').set(auth).send({ itemId: 'theme-lavender' }), // 150
      request(app).post('/api/shop/buy').set(auth).send({ itemId: 'frame-hearts' }), // 100
    ]);
    expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
    const shop = await request(app).get('/api/shop').set(auth);
    expect(shop.body.coins).toBeGreaterThanOrEqual(0);
    const owned = shop.body.items.filter((i: { owned: boolean; price: number }) => i.owned && i.price > 0);
    expect(owned).toHaveLength(1);
    const equip = await request(app).post('/api/shop/equip').set(auth).send({ itemId: owned[0].id });
    expect(equip.status).toBe(200);
    expect((await request(app).post('/api/shop/equip').set(auth).send({ itemId: owned[0].id })).status).toBe(200); // upsert
  });
});
