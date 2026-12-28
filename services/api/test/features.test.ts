import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { BuiltInQuestPlanner, type PlannedQuest, type QuestPlanner } from '../src/clients/QuestPlanner.js';
import { buildContainer } from '../src/container.js';
import { bossFor } from '../src/domain/boss.js';
import { createApp } from '../src/http/app.js';
import { createInMemoryRepositories } from '../src/repositories/memory/index.js';
import { PlannerService } from '../src/services/PlannerService.js';

const noAnalytics = { computeInsights: async () => { throw new Error('not needed'); } };

function setup(options: { aiPlanner?: QuestPlanner; rateLimit?: boolean } = {}) {
  let clock = new Date('2026-12-20T10:00:00Z');
  const now = () => clock;
  const container = buildContainer({
    ...createInMemoryRepositories(now),
    analytics: noAnalytics,
    jwtSecret: 'test-secret',
    now,
    aiPlanner: options.aiPlanner ?? null,
  });
  const app = createApp(container, { rateLimit: options.rateLimit ?? false });
  return { app, setClock: (d: string) => (clock = new Date(d)) };
}

async function signUp(app: ReturnType<typeof createApp>, email = 'nova@example.com') {
  const res = await request(app).post('/api/auth/register').send({ email, name: 'Nova', password: 'correct-horse' });
  return { Authorization: `Bearer ${res.body.token}` };
}

describe('boss battles', () => {
  it('has HP equal to the XP of all quests and takes damage from finished ones', () => {
    const boss = bossFor('p1', [
      { priority: 'high', status: 'done' },
      { priority: 'medium', status: 'todo' },
      { priority: 'low', status: 'in_progress' },
    ]);
    expect(boss).toMatchObject({ maxHp: 85, hp: 35, defeated: false });
    expect(bossFor('p1', []).defeated).toBe(false); // an empty project is not a win
    expect(bossFor('p1', [{ priority: 'low', status: 'done' }]).defeated).toBe(true);
    expect(bossFor('p1', []).name).toBe(bossFor('p1', []).name); // same project, same boss
  });

  it('reports the final blow in the reward and shows the boss in GraphQL', async () => {
    const { app } = setup();
    const auth = await signUp(app);
    const p = (await request(app).post('/api/projects').set(auth).send({ name: 'Launch' })).body.id;
    const a = (await request(app).post(`/api/projects/${p}/tasks`).set(auth).send({ title: 'A', priority: 'high' })).body.id;
    const b = (await request(app).post(`/api/projects/${p}/tasks`).set(auth).send({ title: 'B', priority: 'low' })).body.id;

    const first = await request(app).patch(`/api/tasks/${a}`).set(auth).send({ status: 'done' });
    expect(first.body.reward.bossDefeated).toBeNull();
    const last = await request(app).patch(`/api/tasks/${b}`).set(auth).send({ status: 'done' });
    expect(last.body.reward.bossDefeated).toMatchObject({ name: expect.any(String), icon: expect.any(String) });

    const gql = await request(app)
      .post('/graphql')
      .set(auth)
      .send({ query: `query($id: ID!) { project(id: $id) { boss { maxHp hp defeated } } }`, variables: { id: p } });
    expect(gql.body.data.project.boss).toEqual({ maxHp: 60, hp: 0, defeated: true });
  });
});

describe('weekly XP chart', () => {
  it('sums XP per day for the last 7 days, oldest first', async () => {
    const { app, setClock } = setup();
    const auth = await signUp(app);
    const p = (await request(app).post('/api/projects').set(auth).send({ name: 'Week' })).body.id;
    const quest = async (priority: string) =>
      (await request(app).post(`/api/projects/${p}/tasks`).set(auth).send({ title: 'Q', priority })).body.id;
    const done = (id: string) => request(app).patch(`/api/tasks/${id}`).set(auth).send({ status: 'done' });

    setClock('2026-12-10T10:00:00Z');
    await done(await quest('high')); // too old for the chart
    setClock('2026-12-18T10:00:00Z');
    await done(await quest('medium'));
    setClock('2026-12-20T09:00:00Z');
    await done(await quest('low'));
    await done(await quest('high'));

    const profile = await request(app).get('/api/player').set(auth);
    expect(profile.body.weeklyXp).toHaveLength(7);
    expect(profile.body.weeklyXp[0]).toEqual({ day: '2026-12-14', xp: 0 });
    expect(profile.body.weeklyXp[4]).toEqual({ day: '2026-12-18', xp: 25 });
    expect(profile.body.weeklyXp[6]).toEqual({ day: '2026-12-20', xp: 60 });
  });
});

describe('reward shop', () => {
  let app: ReturnType<typeof createApp>;
  let auth: { Authorization: string };

  beforeEach(async () => {
    ({ app } = setup());
    auth = await signUp(app);
    const p = (await request(app).post('/api/projects').set(auth).send({ name: 'Coins' })).body.id;
    for (let i = 0; i < 3; i++) {
      const t = (await request(app).post(`/api/projects/${p}/tasks`).set(auth).send({ title: `Q${i}`, priority: 'high' })).body.id;
      await request(app).patch(`/api/tasks/${t}`).set(auth).send({ status: 'done' }); // 3 × 50 = 150 coins
    }
  });

  it('starts with the free items owned and equipped', async () => {
    const shop = (await request(app).get('/api/shop').set(auth)).body;
    expect(shop.coins).toBe(150);
    expect(shop.loadout).toEqual({ theme: 'theme-sakura', frame: 'frame-none' });
    expect(shop.items.find((i: { id: string }) => i.id === 'theme-sakura')).toMatchObject({ owned: true, equipped: true });
  });

  it('spends coins but never XP, and refuses what you cannot afford or already own', async () => {
    const bought = await request(app).post('/api/shop/buy').set(auth).send({ itemId: 'theme-lavender' });
    expect(bought.status).toBe(200);
    expect(bought.body.coins).toBe(0);

    const again = await request(app).post('/api/shop/buy').set(auth).send({ itemId: 'theme-lavender' });
    expect(again.status).toBe(409);
    const broke = await request(app).post('/api/shop/buy').set(auth).send({ itemId: 'frame-hearts' });
    expect(broke.status).toBe(409);
    expect(broke.body.error.code).toBe('INSUFFICIENT_COINS');

    expect((await request(app).get('/api/player').set(auth)).body.totalXp).toBe(150);
  });

  it('ignores any price the client sends and rejects unknown items', async () => {
    const cheat = await request(app).post('/api/shop/buy').set(auth).send({ itemId: 'frame-crown', price: 0 });
    expect(cheat.body.error.code).toBe('INSUFFICIENT_COINS');
    const unknown = await request(app).post('/api/shop/buy').set(auth).send({ itemId: 'free-money' });
    expect(unknown.status).toBe(400);
  });

  it('can spend the same coins only once, even with two requests at the same time', async () => {
    const [a, b] = await Promise.all([
      request(app).post('/api/shop/buy').set(auth).send({ itemId: 'theme-lavender' }), // 150
      request(app).post('/api/shop/buy').set(auth).send({ itemId: 'frame-hearts' }), // 100
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await request(app).get('/api/shop').set(auth)).body.coins).toBeGreaterThanOrEqual(0);
  });

  it('equips only owned items and shows the loadout in GraphQL', async () => {
    const early = await request(app).post('/api/shop/equip').set(auth).send({ itemId: 'theme-lavender' });
    expect(early.body.error.code).toBe('NOT_OWNED');

    await request(app).post('/api/shop/buy').set(auth).send({ itemId: 'theme-lavender' });
    const equipped = await request(app).post('/api/shop/equip').set(auth).send({ itemId: 'theme-lavender' });
    expect(equipped.body.loadout).toEqual({ theme: 'theme-lavender', frame: 'frame-none' });

    const gql = await request(app).post('/graphql').set(auth).send({ query: '{ player { coins loadout { theme frame } } }' });
    expect(gql.body.data.player).toEqual({ coins: 0, loadout: { theme: 'theme-lavender', frame: 'frame-none' } });
  });
});

describe('AI quest helper', () => {
  const fixed = (quests: unknown, source: 'ai' = 'ai'): QuestPlanner => ({
    source,
    plan: async () => quests as PlannedQuest[],
  });
  const now = () => new Date('2026-12-20T10:00:00Z');
  const silent = () => {};

  it('uses the built-in planner when no AI is configured', async () => {
    const plan = await new PlannerService(new BuiltInQuestPlanner(), null, now).plan({ goal: 'Build a portfolio site' });
    expect(plan.source).toBe('built-in');
    expect(plan.quests.length).toBeGreaterThanOrEqual(4);
    expect(plan.quests[0].dueDate).toBe('2026-12-21');
  });

  it('splits a goal with several parts into one quest per part', async () => {
    const plan = await new BuiltInQuestPlanner().plan('design the logo, write the copy and launch the site');
    expect(plan.map((q) => q.title)).toEqual(expect.arrayContaining(['Design the logo', 'Write the copy', 'Launch the site']));
  });

  it('uses valid AI output and turns days into dates', async () => {
    const ai = fixed([{ title: 'Sketch ideas', priority: 'low', dueInDays: 0 }, { title: 'Ship it', priority: 'high', dueInDays: 3 }]);
    const plan = await new PlannerService(new BuiltInQuestPlanner(), ai, now, silent).plan({ goal: 'Make a game' });
    expect(plan).toEqual({
      source: 'ai',
      quests: [
        { title: 'Sketch ideas', priority: 'low', dueDate: '2026-12-20' },
        { title: 'Ship it', priority: 'high', dueDate: '2026-12-23' },
      ],
    });
  });

  it('cleans control characters out of AI titles', async () => {
    const ai = fixed([{ title: 'Plan\u0000 the\u202e\n  launch', priority: 'medium', dueInDays: 1 }]);
    const plan = await new PlannerService(new BuiltInQuestPlanner(), ai, now, silent).plan({ goal: 'Launch' });
    expect(plan.quests[0].title).toBe('Plan the launch');
  });

  it.each([
    ['too many quests', Array.from({ length: 9 }, () => ({ title: 'x', priority: 'low', dueInDays: 1 }))],
    ['an unknown priority', [{ title: 'x', priority: 'urgent', dueInDays: 1 }]],
    ['a due date far away', [{ title: 'x', priority: 'low', dueInDays: 999 }]],
    ['an over-long title', [{ title: 'x'.repeat(500), priority: 'low', dueInDays: 1 }]],
    ['no quests', []],
  ])('falls back to the built-in planner when the AI returns %s', async (_label, quests) => {
    const plan = await new PlannerService(new BuiltInQuestPlanner(), fixed(quests), now, silent).plan({ goal: 'Learn piano' });
    expect(plan.source).toBe('built-in');
  });

  it('falls back when the AI call fails', async () => {
    const broken: QuestPlanner = { source: 'ai', plan: async () => { throw new Error('timeout'); } };
    const plan = await new PlannerService(new BuiltInQuestPlanner(), broken, now, silent).plan({ goal: 'Learn piano' });
    expect(plan.source).toBe('built-in');
  });

  it('serves plans over REST, validates the goal and needs a login', async () => {
    const { app } = setup();
    const auth = await signUp(app);
    expect((await request(app).post('/api/ai/plan').send({ goal: 'Learn piano' })).status).toBe(401);
    expect((await request(app).post('/api/ai/plan').set(auth).send({ goal: '' })).status).toBe(400);
    const ok = await request(app).post('/api/ai/plan').set(auth).send({ goal: 'Learn piano' });
    expect(ok.status).toBe(200);
    expect(ok.body.source).toBe('built-in');
    expect((await request(app).get('/api/ai/status').set(auth)).body).toEqual({ aiEnabled: false });
  });

  it('rate-limits plans per player', async () => {
    const { app } = setup({ rateLimit: true });
    const auth = await signUp(app);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) statuses.push((await request(app).post('/api/ai/plan').set(auth).send({ goal: 'Learn piano' })).status);
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
