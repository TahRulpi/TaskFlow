import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import type { Container } from '../container.js';
import { requireAuth, userId } from './middleware.js';

export function authRoutes(c: Container, opts: { rateLimit: boolean }) {
  const router = Router();
  if (opts.rateLimit) {
    // Slow down password guessing.
    router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false }));
  }
  router.post('/register', async (req, res) => {
    res.status(201).json(await c.auth.register(req.body));
  });
  router.post('/login', async (req, res) => {
    res.json(await c.auth.login(req.body));
  });
  router.get('/me', requireAuth(c.auth), async (req, res) => {
    res.json(await c.auth.me(userId(req)));
  });
  return router;
}

export function projectRoutes(c: Container) {
  const router = Router();
  router.use(requireAuth(c.auth));

  router.get('/', async (req, res) => {
    res.json(await c.projects.list(userId(req)));
  });
  router.post('/', async (req, res) => {
    res.status(201).json(await c.projects.create(userId(req), req.body));
  });
  router.get('/:id', async (req, res) => {
    res.json(await c.projects.getOwned(userId(req), req.params.id));
  });
  router.patch('/:id', async (req, res) => {
    res.json(await c.projects.update(userId(req), req.params.id, req.body));
  });
  router.delete('/:id', async (req, res) => {
    await c.projects.remove(userId(req), req.params.id);
    res.status(204).end();
  });

  router.get('/:id/tasks', async (req, res) => {
    res.json(await c.tasks.list(userId(req), req.params.id, req.query.status));
  });
  router.post('/:id/tasks', async (req, res) => {
    res.status(201).json(await c.tasks.create(userId(req), req.params.id, req.body));
  });
  router.get('/:id/insights', async (req, res) => {
    res.json({ insights: await c.insights.forProject(userId(req), req.params.id) });
  });
  return router;
}

export function playerRoutes(c: Container) {
  const router = Router();
  router.use(requireAuth(c.auth));
  router.get('/', async (req, res) => {
    res.json(await c.player.getProfile(userId(req)));
  });
  return router;
}

export function shopRoutes(c: Container) {
  const router = Router();
  router.use(requireAuth(c.auth));
  router.get('/', async (req, res) => {
    res.json(await c.shop.getShop(userId(req)));
  });
  router.post('/buy', async (req, res) => {
    res.json(await c.shop.buy(userId(req), req.body));
  });
  router.post('/equip', async (req, res) => {
    res.json(await c.shop.equip(userId(req), req.body));
  });
  return router;
}

export function aiRoutes(c: Container, opts: { rateLimit: boolean }) {
  const router = Router();
  router.use(requireAuth(c.auth));
  router.get('/status', (_req, res) => {
    res.json({ aiEnabled: c.planner.aiEnabled });
  });
  if (opts.rateLimit) {
    // Each AI call costs money: cap it per player, not per IP.
    router.use(
      rateLimit({
        windowMs: 10 * 60 * 1000,
        limit: 10,
        keyGenerator: (req) => userId(req),
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: { code: 'RATE_LIMITED', message: 'Too many plans for now. Try again in a few minutes.' } },
      }),
    );
  }
  router.post('/plan', async (req, res) => {
    res.json(await c.planner.plan(req.body));
  });
  return router;
}

export function taskRoutes(c: Container) {
  const router = Router();
  router.use(requireAuth(c.auth));
  router.patch('/:id', async (req, res) => {
    res.json(await c.tasks.update(userId(req), req.params.id, req.body));
  });
  router.delete('/:id', async (req, res) => {
    await c.tasks.remove(userId(req), req.params.id);
    res.status(204).end();
  });
  return router;
}
