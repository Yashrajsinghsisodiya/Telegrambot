import { Router } from 'express';
import { voteInputSchema } from '../../src/types/schemas';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';
import { MakeClient, MakeIntegrationError } from '../services/makeClient';
import { PersistentStore, StoreError } from '../services/persistentStore';

export function createVotesRouter(
  store: PersistentStore,
  makeClient: MakeClient,
  requireUser: (req: AuthenticatedRequest, res: any, next: any) => void,
  idempotencyMiddleware: any
) {
  const router = Router();

  router.post(
    '/',
    requireUser,
    idempotencyMiddleware,
    async (req: AuthenticatedRequest, res) => {
      const parsed = voteInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
        });
        return;
      }

      const session = req.session!;
      try {
        await makeClient.dispatch({
          action: 'submit_vote',
          payload: {
            campaign_id: parsed.data.campaignId,
            suggestion_id: parsed.data.suggestionId,
            telegram_user_id: session.userId,
          },
        });

        const result = store.castVote(
          parsed.data.campaignId,
          parsed.data.suggestionId,
          {
            id: Number(session.userId),
            firstName: session.firstName,
            lastName: session.lastName,
            username: session.username,
          }
        );

        res.status(201).json({
          success: true,
          message: 'Vote recorded',
          data: result,
        });
      } catch (err) {
        if (err instanceof MakeIntegrationError || err instanceof StoreError) {
          res.status(err.statusCode).json({
            success: false,
            error: {
              code: err instanceof StoreError ? err.code : 'MAKE_WEBHOOK_ERROR',
              details: err.message,
            },
          });
          return;
        }
        res.status(500).json({
          success: false,
          error: { code: 'INTERNAL_ERROR', details: 'Failed to cast vote' },
        });
      }
    }
  );

  router.delete('/:id', requireUser, (req: AuthenticatedRequest, res) => {
    const session = req.session!;
    const campaignId =
      typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;

    try {
      if (campaignId) {
        store.removeVoteBySuggestion(campaignId, req.params.id, session.userId);
      } else {
        store.removeVoteById(req.params.id, session.userId);
      }
      res.json({ success: true, message: 'Vote removed' });
    } catch (err) {
      if (err instanceof StoreError) {
        res.status(err.statusCode).json({
          success: false,
          error: { code: err.code, details: err.message },
        });
        return;
      }
      res.status(500).json({
        success: false,
        error: { code: 'INTERNAL_ERROR', details: 'Failed to remove vote' },
      });
    }
  });

  return router;
}
