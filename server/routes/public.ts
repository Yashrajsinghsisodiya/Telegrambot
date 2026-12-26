import { Router } from 'express';
import { CAMPAIGN_TEMPLATES } from '../../src/config/templates/presets';
import { submitSuggestionSchema } from '../../src/types/schemas';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';
import type { MakeClient } from '../services/makeClient';
import { MakeIntegrationError } from '../services/makeClient';
import { PersistentStore, StoreError } from '../services/persistentStore';

export function createPublicRouter(
  store: PersistentStore,
  makeClient: MakeClient,
  auth: {
    optionalUser: (req: AuthenticatedRequest, res: any, next: any) => void;
    requireUser: (req: AuthenticatedRequest, res: any, next: any) => void;
  },
  idempotencyMiddleware: any
) {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        timestamp: new Date().toISOString(),
        makeConfigured: makeClient.isActionConfigured('submit_suggestion'),
      },
    });
  });

  router.get('/app/config', (_req, res) => {
    res.json({
      success: true,
      data: store.getApplicationConfig(),
    });
  });

  router.get('/templates', (_req, res) => {
    res.json({
      success: true,
      data: CAMPAIGN_TEMPLATES,
    });
  });

  router.get('/campaigns', (_req, res) => {
    res.json({
      success: true,
      data: store.getCampaigns(false),
    });
  });

  router.get('/campaigns/:id', (req, res) => {
    const campaign = store.getCampaignById(req.params.id);
    if (!campaign) {
      res.status(404).json({
        success: false,
        error: { code: 'NOT_FOUND', details: 'Campaign not found' },
      });
      return;
    }
    res.json({ success: true, data: campaign });
  });

  router.post(
    '/submissions',
    auth.requireUser,
    idempotencyMiddleware,
    async (req: AuthenticatedRequest, res) => {
      const parsed = submitSuggestionSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
        });
        return;
      }

      const session = req.session!;
      const idempotencyKey =
        typeof req.headers['idempotency-key'] === 'string'
          ? req.headers['idempotency-key']
          : undefined;

      try {
        // Dispatch to Make.com first if configured; fail safely without discarding data
        await makeClient.dispatch({
          action: 'submit_suggestion',
          idempotencyKey,
          payload: {
            campaign_id: parsed.data.campaignId,
            telegram_user_id: session.userId,
            telegram_username: session.username,
            values: parsed.data.values,
          },
        });

        const result = store.createSubmission(
          parsed.data.campaignId,
          {
            id: Number(session.userId),
            firstName: session.firstName,
            lastName: session.lastName,
            username: session.username,
          },
          parsed.data.values
        );

        res.status(201).json({
          success: true,
          message: 'Suggestion submitted successfully',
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
          error: { code: 'INTERNAL_ERROR', details: 'Failed to process submission' },
        });
      }
    }
  );

  router.get('/submissions/me', auth.requireUser, (req: AuthenticatedRequest, res) => {
    const campaignId =
      typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    const records = store.getUserSubmissions(req.session!.userId, campaignId);
    res.json({ success: true, data: records });
  });

  const handleResultsQuery = (req: AuthenticatedRequest, res: any) => {
    const campaignId =
      typeof req.query.campaignId === 'string'
        ? req.query.campaignId
        : store.getCampaigns(true)[0]?.campaignId;

    if (!campaignId) {
      res.status(404).json({
        success: false,
        error: { code: 'NO_CAMPAIGNS', details: 'No active campaign found' },
      });
      return;
    }

    try {
      const data = store.getLeaderboard(
        campaignId,
        {
          search: typeof req.query.search === 'string' ? req.query.search : undefined,
          category:
            typeof req.query.category === 'string' ? req.query.category : undefined,
          sort:
            req.query.sort === 'newest' || req.query.sort === 'votes'
              ? req.query.sort
              : 'popular',
          page: req.query.page ? Number(req.query.page) : 1,
          limit: req.query.limit ? Number(req.query.limit) : 20,
        },
        req.session?.userId
      );
      res.json({ success: true, data });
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
        error: { code: 'INTERNAL_ERROR', details: 'Failed to fetch results' },
      });
    }
  };

  router.get('/results', auth.optionalUser, handleResultsQuery);
  router.get('/leaderboard', auth.optionalUser, handleResultsQuery);

  return router;
}
