import { Router } from 'express';
import { z } from 'zod';
import type { ServerConfig } from '../config';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';
import type { PersistentStore } from '../services/persistentStore';
import {
  createSessionToken,
  revokeSessionToken,
  verifyTelegramInitData,
} from '../services/telegramAuth';

const authBodySchema = z.object({
  initData: z.string().optional(),
  devUser: z
    .object({
      id: z.number().int().positive(),
      firstName: z.string().min(1),
      lastName: z.string().optional(),
      username: z.string().optional(),
    })
    .optional(),
});

export function createAuthRouter(
  config: ServerConfig,
  store: PersistentStore,
  requireUser: (req: AuthenticatedRequest, res: any, next: any) => void
) {
  const router = Router();

  router.post('/telegram', (req, res) => {
    const parsed = authBodySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
      });
      return;
    }

    const { initData, devUser } = parsed.data;

    try {
      let verifiedUser;
      let isDevSession = false;

      if (initData && initData.trim().length > 0) {
        const verified = verifyTelegramInitData(
          initData,
          config.botToken,
          config.initDataMaxAgeSeconds
        );
        verifiedUser = verified.user;
      } else if (devUser && config.devAuthEnabled && config.nodeEnv !== 'production') {
        verifiedUser = devUser;
        isDevSession = true;
      } else {
        res.status(401).json({
          success: false,
          error: {
            code: 'AUTH_REQUIRED',
            details: 'Valid Telegram initData is required',
          },
        });
        return;
      }

      const userRecord = store.upsertUser(verifiedUser);
      if (userRecord.status === 'blocked') {
        res.status(403).json({
          success: false,
          error: { code: 'USER_BLOCKED', details: 'User account is blocked' },
        });
        return;
      }

      const token = createSessionToken(
        verifiedUser,
        config.sessionSecret,
        config.sessionTtlSeconds,
        isDevSession
      );
      const admin = store.getAdminByTelegramId(String(verifiedUser.id));

      res.json({
        success: true,
        data: {
          token,
          user: verifiedUser,
          isAdmin: Boolean(admin),
          adminRole: admin?.role ?? null,
          expiresInSeconds: config.sessionTtlSeconds,
          isDevSession,
        },
      });
    } catch (err) {
      res.status(401).json({
        success: false,
        error: {
          code: 'TELEGRAM_AUTH_FAILED',
          details: err instanceof Error ? err.message : 'Authentication failed',
        },
      });
    }
  });

  router.post('/logout', requireUser, (req: AuthenticatedRequest, res) => {
    if (req.session?.jti) {
      revokeSessionToken(req.session.jti);
    }
    res.json({ success: true, message: 'Logged out successfully' });
  });

  router.get('/me', requireUser, (req: AuthenticatedRequest, res) => {
    const admin = req.session
      ? store.getAdminByTelegramId(req.session.userId)
      : undefined;
    res.json({
      success: true,
      data: {
        userId: req.session?.userId,
        username: req.session?.username,
        firstName: req.session?.firstName,
        isAdmin: Boolean(admin),
        adminRole: admin?.role ?? null,
      },
    });
  });

  return router;
}
