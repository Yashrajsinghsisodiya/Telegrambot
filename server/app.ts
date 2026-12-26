import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { loadServerConfig, type ServerConfig } from './config';
import { createAuthMiddleware } from './middleware/authMiddleware';
import { createIdempotencyMiddleware } from './middleware/idempotency';
import { createRateLimiter } from './middleware/rateLimiter';
import { createAdminRouter } from './routes/admin';
import { createAuthRouter } from './routes/auth';
import { createPublicRouter } from './routes/public';
import { createVotesRouter } from './routes/votes';
import { MakeClient } from './services/makeClient';
import { PersistentStore } from './services/persistentStore';

export function createApp(overrideConfig?: Partial<ServerConfig>) {
  const config: ServerConfig = {
    ...loadServerConfig(),
    ...overrideConfig,
  };

  const store = new PersistentStore(config.dataFilePath, config.adminTelegramIds);
  const makeClient = new MakeClient(config);
  const auth = createAuthMiddleware(config, store);
  const idempotency = createIdempotencyMiddleware(store);
  const writeRateLimit = createRateLimiter({ windowMs: 60_000, maxRequests: 60 });

  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/auth', createAuthRouter(config, store, auth.requireUser));
  app.use(
    '/api',
    writeRateLimit,
    createPublicRouter(store, makeClient, auth, idempotency)
  );
  app.use(
    '/api/votes',
    writeRateLimit,
    createVotesRouter(store, makeClient, auth.requireUser, idempotency)
  );
  app.use('/api/admin', createAdminRouter(config, store, makeClient, auth.requireRole));

  return { app, config, store, makeClient };
}
