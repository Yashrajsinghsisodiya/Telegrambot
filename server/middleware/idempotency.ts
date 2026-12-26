import type { NextFunction, Request, Response } from 'express';
import type { PersistentStore } from '../services/persistentStore';

export function createIdempotencyMiddleware(store: PersistentStore) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.headers['idempotency-key'];
    if (typeof key !== 'string' || !key.trim()) {
      next();
      return;
    }

    const scopedKey = `${req.method}:${req.path}:${key.trim()}`;
    const cached = store.getIdempotency(scopedKey);
    if (cached) {
      res.status(cached.status).json(cached.body);
      return;
    }

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode >= 200 && res.statusCode < 500) {
        store.setIdempotency(scopedKey, res.statusCode, body);
      }
      return originalJson(body);
    }) as Response['json'];

    next();
  };
}
