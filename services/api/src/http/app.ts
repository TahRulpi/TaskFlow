import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { Container } from '../container.js';
import { createGraphQLHandler } from '../graphql/schema.js';
import { errorHandler } from './middleware.js';
import { aiRoutes, authRoutes, playerRoutes, projectRoutes, shopRoutes, taskRoutes } from './routes.js';

export interface AppOptions {
  corsOrigins?: string[];
  rateLimit?: boolean;
  /** Trust one proxy hop (Render, nginx) so rate limits key on the real client IP. */
  trustProxy?: boolean;
}

export function createApp(container: Container, options: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (options.trustProxy) app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false })); // CSP off so the GraphiQL page loads
  app.use(cors({ origin: options.corsOrigins?.length ? options.corsOrigins : false }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.use('/api/auth', authRoutes(container, { rateLimit: options.rateLimit ?? true }));
  app.use('/api/projects', projectRoutes(container));
  app.use('/api/tasks', taskRoutes(container));
  app.use('/api/player', playerRoutes(container));
  app.use('/api/shop', shopRoutes(container));
  app.use('/api/ai', aiRoutes(container, { rateLimit: options.rateLimit ?? true }));

  const yoga = createGraphQLHandler(container);
  app.use(yoga.graphqlEndpoint, (req, res) => yoga(req, res));

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use(errorHandler);
  return app;
}
