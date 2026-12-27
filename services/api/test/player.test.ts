import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildContainer } from '../src/container.js';
import { computeStreaks, levelFromXp } from '../src/domain/player.js';
import { createApp } from '../src/http/app.js';
import { createInMemoryRepositories } from '../src/repositories/memory/index.js';

describe('level curve', () => {
  it('needs 100 × level XP to reach the next level', () => {
    expect(levelFromXp(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForNextLevel: 100 });
    expect(levelFromXp(99).level).toBe(1);
    expect(levelFromXp(100)).toEqual({ level: 2, xpIntoLevel: 0, xpForNextLevel: 200 });
    expect(levelFromXp(299).level).toBe(2);
    expect(levelFromXp(300).level).toBe(3);
    expect(levelFromXp(1000).level).toBe(5);
  });
});

describe('streaks', () => {
  it('counts consecutive days and keeps the streak alive until the day after', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-10', '2026-12-11'];
    expect(computeStreaks(days, '2026-12-11')).toEqual({ current: 2, longest: 3 });
    expect(computeStreaks(days, '2026-12-12')).toEqual({ current: 2, longest: 3 }); // still alive
    expect(computeStreaks(days, '2026-12-13')).toEqual({ current: 0, longest: 3 }); // broken
  });

  it('ignores several completions on the same day and works across months', () => {
    expect(computeStreaks(['2026-11-30', '2026-12-01', '2026-12-01'], '2026-12-01')).toEqual({ current: 2, longest: 2 });
    expect(computeStreaks([], '2026-12-01')).toEqual({ current: 0, longest: 0 });
  });
});

describe('player progression (API)', () => {
  let app: ReturnType<typeof createApp>;
  let clock: Date;
  let auth: { Authorization: string };

  beforeEach(async () => {
    clock = new Date('2026-12-20T10:00:00Z');
    const now = () => clock;
    const container = buildContainer({
      ...createInMemoryRepositories(now),
      analytics: { computeInsights: async () => { throw new Error('not needed'); } },
      jwtSecret: 'test-secret',
      now,
    });
    app = createApp(container, { rateLimit: false });
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'nova@example.com', name: 'Nova', password: 'correct-horse' });
    auth = { Authorization: `Bearer ${res.body.token}` };
  });

  async function newProject() {
    return (await request(app).post('/api/projects').set(auth).send({ name: 'Quest board' })).body.id as string;
  }

  async function newTask(projectId: string, body: object) {
    return (await request(app).post(`/api/projects/${projectId}/tasks`).set(auth).send(body)).body.id as string;
  }

  const complete = (taskId: string) => request(app).patch(`/api/tasks/${taskId}`).set(auth).send({ status: 'done' });

  it('starts a new player at level 1 with every badge locked', async () => {
    const res = await request(app).get('/api/player').set(auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ level: 1, totalXp: 0, currentStreak: 0, questsCompleted: 0 });
    expect(res.body.badges.length).toBeGreaterThan(0);
    expect(res.body.badges.every((b: { earnedAt: string | null }) => b.earnedAt === null)).toBe(true);
  });

  it('awards XP by rarity, unlocks First Quest and levels up', async () => {
    const p = await newProject();
    const epic = await newTask(p, { title: 'Boss fight', priority: 'high' });
    const rare = await newTask(p, { title: 'Side quest', priority: 'medium' });

    const first = await complete(epic);
    expect(first.body.status).toBe('done');
    expect(first.body.reward).toMatchObject({ xpGained: 50, totalXp: 50, level: 1, leveledUp: false });
    expect(first.body.reward.newBadges.map((b: { id: string }) => b.id)).toEqual(['first-quest']);

    const before = await complete(await newTask(p, { title: 'A', priority: 'medium' })); // 75 XP
    expect(before.body.reward).toMatchObject({ totalXp: 75, level: 1, leveledUp: false });
    const levelUp = await complete(rare); // 100 XP: exactly the Lv 2 threshold
    expect(levelUp.body.reward).toMatchObject({ xpGained: 25, totalXp: 100, level: 2, leveledUp: true });
  });

  it('pays XP only once per quest, even if it is moved out of done and back', async () => {
    const p = await newProject();
    const t = await newTask(p, { title: 'Farm me', priority: 'high' });

    expect((await complete(t)).body.reward.xpGained).toBe(50);
    await request(app).patch(`/api/tasks/${t}`).set(auth).send({ status: 'todo' });
    expect((await complete(t)).body.reward).toBeNull();

    const profile = await request(app).get('/api/player').set(auth);
    expect(profile.body.totalXp).toBe(50);
  });

  it('gives no reward for edits that are not a completion', async () => {
    const p = await newProject();
    const t = await newTask(p, { title: 'Rename me' });
    const res = await request(app).patch(`/api/tasks/${t}`).set(auth).send({ title: 'Renamed' });
    expect(res.body.reward).toBeNull();
  });

  it('unlocks Perfect Project when every quest in a 3+ quest project is done', async () => {
    const p = await newProject();
    const ids = [await newTask(p, { title: '1' }), await newTask(p, { title: '2' }), await newTask(p, { title: '3' })];
    await complete(ids[0]);
    await complete(ids[1]);
    const last = await complete(ids[2]);
    expect(last.body.reward.newBadges.map((b: { id: string }) => b.id)).toContain('perfect-project');
  });

  it('tracks a daily streak and unlocks On Fire after 7 days', async () => {
    const p = await newProject();
    let last;
    for (let day = 0; day < 7; day++) {
      clock = new Date(Date.UTC(2026, 11, 20 + day, 10));
      last = await complete(await newTask(p, { title: `Day ${day}` }));
    }
    expect(last!.body.reward.newBadges.map((b: { id: string }) => b.id)).toContain('on-fire');

    const profile = await request(app).get('/api/player').set(auth);
    expect(profile.body).toMatchObject({ currentStreak: 7, longestStreak: 7 });
  });

  it('exposes the profile through GraphQL', async () => {
    const p = await newProject();
    await complete(await newTask(p, { title: 'Quest', priority: 'low' }));
    const res = await request(app)
      .post('/graphql')
      .set(auth)
      .send({ query: '{ player { level totalXp questsCompleted badges { id earnedAt } } }' });
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.player).toMatchObject({ level: 1, totalXp: 10, questsCompleted: 1 });
  });
});
