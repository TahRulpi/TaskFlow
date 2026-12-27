import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnalyticsClient } from '../src/clients/AnalyticsClient.js';
import { buildContainer } from '../src/container.js';
import type { Insights, Task } from '../src/domain/types.js';
import { createApp } from '../src/http/app.js';
import { createInMemoryRepositories } from '../src/repositories/memory/index.js';

class FakeAnalytics implements AnalyticsClient {
  down = false;
  async computeInsights(tasks: Task[]): Promise<Insights> {
    if (this.down) throw new Error('connection refused');
    const done = tasks.filter((t) => t.status === 'done').length;
    return {
      total: tasks.length,
      completed: done,
      completionRate: tasks.length ? done / tasks.length : 0,
      overdue: 0,
      byStatus: { todo: 0, in_progress: 0, done },
      byPriority: { low: 0, medium: 0, high: 0 },
      healthScore: 100,
    };
  }
}

let app: ReturnType<typeof createApp>;
let analytics: FakeAnalytics;

beforeEach(() => {
  analytics = new FakeAnalytics();
  const container = buildContainer({
    ...createInMemoryRepositories(),
    analytics,
    jwtSecret: 'test-secret',
  });
  app = createApp(container, { rateLimit: false });
});

async function registerUser(email = 'ada@example.com') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, name: 'Ada', password: 'correct-horse' });
  expect(res.status).toBe(201);
  return res.body.token as string;
}

describe('auth', () => {
  it('registers, logs in and returns the current user without the password hash', async () => {
    await registerUser();
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ADA@example.com', password: 'correct-horse' });
    expect(login.status).toBe(200);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
    expect(me.body).toMatchObject({ email: 'ada@example.com', name: 'Ada' });
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('rejects duplicate emails, weak passwords and wrong passwords', async () => {
    await registerUser();
    const dup = await request(app)
      .post('/api/auth/register')
      .send({ email: 'ada@example.com', name: 'Ada', password: 'correct-horse' });
    expect(dup.status).toBe(409);

    const weak = await request(app)
      .post('/api/auth/register')
      .send({ email: 'bob@example.com', name: 'Bob', password: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.body.error.code).toBe('VALIDATION_ERROR');

    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'ada@example.com', password: 'nope-nope' });
    expect(wrong.status).toBe(401);
  });

  it('rejects requests with no token or a forged token', async () => {
    expect((await request(app).get('/api/projects')).status).toBe(401);
    const forged = await request(app).get('/api/projects').set('Authorization', 'Bearer abc.def.ghi');
    expect(forged.status).toBe(401);
  });
});

describe('projects and tasks (REST)', () => {
  it('runs the full task lifecycle', async () => {
    const token = await registerUser();
    const auth = { Authorization: `Bearer ${token}` };

    const project = await request(app).post('/api/projects').set(auth).send({ name: 'Website' });
    expect(project.status).toBe(201);
    const pid = project.body.id;

    const task = await request(app)
      .post(`/api/projects/${pid}/tasks`)
      .set(auth)
      .send({ title: 'Design homepage', priority: 'high', dueDate: '2030-01-01' });
    expect(task.status).toBe(201);
    expect(task.body).toMatchObject({ status: 'todo', priority: 'high' });

    const moved = await request(app).patch(`/api/tasks/${task.body.id}`).set(auth).send({ status: 'done' });
    expect(moved.body.status).toBe('done');

    const done = await request(app).get(`/api/projects/${pid}/tasks?status=done`).set(auth);
    expect(done.body).toHaveLength(1);

    const insights = await request(app).get(`/api/projects/${pid}/insights`).set(auth);
    expect(insights.body.insights).toMatchObject({ total: 1, completed: 1 });

    expect((await request(app).delete(`/api/tasks/${task.body.id}`).set(auth)).status).toBe(204);
  });

  it("hides other users' projects and tasks behind 404", async () => {
    const alice = { Authorization: `Bearer ${await registerUser('alice@example.com')}` };
    const mallory = { Authorization: `Bearer ${await registerUser('mallory@example.com')}` };

    const project = await request(app).post('/api/projects').set(alice).send({ name: 'Secret' });
    const task = await request(app).post(`/api/projects/${project.body.id}/tasks`).set(alice).send({ title: 'x' });

    expect((await request(app).get(`/api/projects/${project.body.id}`).set(mallory)).status).toBe(404);
    expect((await request(app).patch(`/api/tasks/${task.body.id}`).set(mallory).send({ status: 'done' })).status).toBe(404);
    expect((await request(app).get('/api/projects').set(mallory)).body).toEqual([]);
  });

  it('validates task input', async () => {
    const auth = { Authorization: `Bearer ${await registerUser()}` };
    const project = await request(app).post('/api/projects').set(auth).send({ name: 'P' });
    const bad = await request(app)
      .post(`/api/projects/${project.body.id}/tasks`)
      .set(auth)
      .send({ title: '', status: 'blocked', dueDate: 'tomorrow' });
    expect(bad.status).toBe(400);
    expect(Object.keys(bad.body.error.details)).toEqual(expect.arrayContaining(['title', 'status', 'dueDate']));
  });

  it('keeps working when the analytics service is down', async () => {
    const auth = { Authorization: `Bearer ${await registerUser()}` };
    const project = await request(app).post('/api/projects').set(auth).send({ name: 'P' });
    analytics.down = true;
    const res = await request(app).get(`/api/projects/${project.body.id}/insights`).set(auth);
    expect(res.status).toBe(200);
    expect(res.body.insights).toBeNull();
  });
});

describe('GraphQL', () => {
  const gql = (token: string | null, query: string, variables?: object) => {
    const req = request(app).post('/graphql').send({ query, variables });
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('creates and reads a project with nested tasks and insights in one query', async () => {
    const token = await registerUser();
    const created = await gql(token, 'mutation { createProject(input: { name: "API" }) { id } }');
    const id = created.body.data.createProject.id;
    await gql(token, 'mutation($p: ID!) { createTask(projectId: $p, input: { title: "Write docs" }) { id } }', { p: id });

    const res = await gql(
      token,
      'query($id: ID!) { project(id: $id) { name taskCount tasks { title status } insights { total } } }',
      { id },
    );
    expect(res.body.errors).toBeUndefined();
    expect(res.body.data.project).toEqual({
      name: 'API',
      taskCount: 1,
      tasks: [{ title: 'Write docs', status: 'todo' }],
      insights: { total: 1 },
    });
  });

  it('returns UNAUTHENTICATED without a token and a validation code for bad input', async () => {
    const anon = await gql(null, '{ projects { id } }');
    expect(anon.body.errors[0].extensions.code).toBe('UNAUTHENTICATED');

    const token = await registerUser();
    const bad = await gql(token, 'mutation { createProject(input: { name: "" }) { id } }');
    expect(bad.body.errors[0].extensions.code).toBe('VALIDATION_ERROR');
  });
});
