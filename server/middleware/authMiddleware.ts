import type { NextFunction, Request, Response } from 'express';
import type { ServerConfig } from '../config';
import type { PersistentStore } from '../services/persistentStore';
import { verifySessionToken, type SessionPayload } from '../services/telegramAuth';
import type { AdminRole, AdminUser } from '../../src/types';

export interface AuthenticatedRequest extends Request {
  session?: SessionPayload;
  adminUser?: AdminUser;
}

const ROLE_WEIGHT: Record<AdminRole, number> = {
  moderator: 1,
  admin: 2,
  owner: 3,
};

function extractBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

export function createAuthMiddleware(config: ServerConfig, store: PersistentStore) {
  const optionalUser = (req: AuthenticatedRequest, _res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (token) {
      try {
        req.session = verifySessionToken(token, config.sessionSecret);
      } catch {
        // Ignore invalid/expired token for optional routes
      }
    }
    next();
  };

  const requireUser = (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const token = extractBearerToken(req);
    if (!token) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', details: 'Missing authentication token' },
      });
      return;
    }

    try {
      const payload = verifySessionToken(token, config.sessionSecret);
      if (config.nodeEnv === 'production' && payload.isDevSession) {
        res.status(401).json({
          success: false,
          error: { code: 'DEV_SESSION_FORBIDDEN', details: 'Development sessions are disabled in production' },
        });
        return;
      }
      req.session = payload;
      next();
    } catch (err) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_SESSION',
          details: err instanceof Error ? err.message : 'Invalid session',
        },
      });
    }
  };

  const requireRole = (minRole: AdminRole) => {
    return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
      requireUser(req, res, () => {
        if (!req.session) return;
        const admin = store.getAdminByTelegramId(req.session.userId);
        if (!admin) {
          res.status(403).json({
            success: false,
            error: { code: 'FORBIDDEN', details: 'Administrator privileges required' },
          });
          return;
        }
        if (ROLE_WEIGHT[admin.role] < ROLE_WEIGHT[minRole]) {
          res.status(403).json({
            success: false,
            error: { code: 'INSUFFICIENT_ROLE', details: `Requires ${minRole} role` },
          });
          return;
        }
        req.adminUser = admin;
        next();
      });
    };
  };

  return { optionalUser, requireUser, requireRole };
}
