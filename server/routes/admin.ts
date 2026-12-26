import { Router } from 'express';
import type { AdminRole } from '../../src/types';
import {
  adminSubmissionPatchSchema,
  adminUserPatchSchema,
  campaignInputSchema,
  mergeSuggestionsSchema,
} from '../../src/types/schemas';
import type { ServerConfig } from '../config';
import type { AuthenticatedRequest } from '../middleware/authMiddleware';
import type { MakeClient } from '../services/makeClient';
import { PersistentStore, StoreError } from '../services/persistentStore';
import { publishToTelegramChannel } from '../services/telegramBotClient';

export function createAdminRouter(
  config: ServerConfig,
  store: PersistentStore,
  makeClient: MakeClient,
  requireRole: (minRole: AdminRole) => any
) {
  const router = Router();

  router.get('/dashboard', requireRole('moderator'), (req, res) => {
    const campaignId =
      typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    const analytics = store.getAnalytics(campaignId);
    const recentSubmissions = store.getAdminSubmissions({ campaignId }).slice(0, 8);
    res.json({
      success: true,
      data: {
        analytics,
        recentSubmissions,
      },
    });
  });

  router.get('/analytics', requireRole('moderator'), (req, res) => {
    const campaignId =
      typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    res.json({
      success: true,
      data: store.getAnalytics(campaignId),
    });
  });

  router.get('/submissions', requireRole('moderator'), (req, res) => {
    const submissions = store.getAdminSubmissions({
      campaignId:
        typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
    });
    res.json({ success: true, data: submissions });
  });

  router.post(
    '/submissions/:id/approve',
    requireRole('moderator'),
    async (req: AuthenticatedRequest, res) => {
      try {
        await makeClient.dispatch({
          action: 'admin_approve',
          payload: {
            submission_id: req.params.id,
            actor_id: req.session!.userId,
          },
        });
        const updated = store.moderateSubmission(
          req.params.id,
          'approved',
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, data: updated });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'ADMIN_ERROR',
            details: err instanceof Error ? err.message : 'Approve failed',
          },
        });
      }
    }
  );

  router.post(
    '/submissions/:id/reject',
    requireRole('moderator'),
    async (req: AuthenticatedRequest, res) => {
      try {
        await makeClient.dispatch({
          action: 'admin_reject',
          payload: {
            submission_id: req.params.id,
            actor_id: req.session!.userId,
          },
        });
        const updated = store.moderateSubmission(
          req.params.id,
          'rejected',
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, data: updated });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'ADMIN_ERROR',
            details: err instanceof Error ? err.message : 'Reject failed',
          },
        });
      }
    }
  );

  router.patch(
    '/submissions/:id',
    requireRole('moderator'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = adminSubmissionPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
        });
        return;
      }
      try {
        await makeClient.dispatch({
          action: 'admin_edit_submission',
          payload: {
            submission_id: req.params.id,
            patch: parsed.data,
          },
        });
        const updated = store.editSubmission(
          req.params.id,
          parsed.data,
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, data: updated });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'ADMIN_ERROR',
            details: err instanceof Error ? err.message : 'Update failed',
          },
        });
      }
    }
  );

  router.delete(
    '/submissions/:id',
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      try {
        store.deleteSubmission(
          req.params.id,
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, message: 'Submission deleted' });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'ADMIN_ERROR',
            details: err instanceof Error ? err.message : 'Delete failed',
          },
        });
      }
    }
  );

  router.post(
    '/suggestions/merge',
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const parsed = mergeSuggestionsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
        });
        return;
      }
      try {
        const merged = store.mergeSuggestions(
          parsed.data.campaignId,
          parsed.data.sourceSuggestionIds,
          parsed.data.targetSuggestionId,
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, data: merged });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'MERGE_ERROR',
            details: err instanceof Error ? err.message : 'Merge failed',
          },
        });
      }
    }
  );

  router.get('/users', requireRole('moderator'), (_req, res) => {
    res.json({ success: true, data: store.getUsers() });
  });

  router.patch(
    '/users/:id',
    requireRole('admin'),
    (req: AuthenticatedRequest, res) => {
      const parsed = adminUserPatchSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
        });
        return;
      }
      try {
        const updated = store.updateUser(
          req.params.id,
          parsed.data,
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, data: updated });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'USER_ERROR',
            details: err instanceof Error ? err.message : 'Update failed',
          },
        });
      }
    }
  );

  router.get('/campaigns', requireRole('moderator'), (_req, res) => {
    res.json({ success: true, data: store.getCampaigns(true) });
  });

  router.post(
    '/campaigns',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = campaignInputSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
        });
        return;
      }
      try {
        const created = store.createCampaign(
          parsed.data,
          req.session!.userId,
          req.adminUser!.role
        );
        await makeClient.dispatch({
          action: 'update_campaign_settings',
          payload: { campaign: created },
        });
        res.status(201).json({ success: true, data: created });
      } catch (err) {
        res.status(500).json({
          success: false,
          error: {
            code: 'CAMPAIGN_ERROR',
            details: err instanceof Error ? err.message : 'Create failed',
          },
        });
      }
    }
  );

  router.patch(
    '/campaigns/:id',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res) => {
      const parsed = campaignInputSchema.partial().safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: { code: 'VALIDATION_ERROR', details: parsed.error.flatten() },
        });
        return;
      }
      try {
        const updated = store.updateCampaign(
          req.params.id,
          parsed.data,
          req.session!.userId,
          req.adminUser!.role
        );
        await makeClient.dispatch({
          action: 'update_campaign_settings',
          payload: { campaign: updated },
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'CAMPAIGN_ERROR',
            details: err instanceof Error ? err.message : 'Update failed',
          },
        });
      }
    }
  );

  router.delete(
    '/campaigns/:id',
    requireRole('owner'),
    (req: AuthenticatedRequest, res) => {
      try {
        store.deleteCampaign(
          req.params.id,
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, message: 'Campaign deleted' });
      } catch (err) {
        res.status(err instanceof StoreError ? err.statusCode : 500).json({
          success: false,
          error: {
            code: err instanceof StoreError ? err.code : 'CAMPAIGN_ERROR',
            details: err instanceof Error ? err.message : 'Delete failed',
          },
        });
      }
    }
  );

  router.get('/settings', requireRole('moderator'), (_req, res) => {
    res.json({ success: true, data: store.getApplicationConfig() });
  });

  router.patch(
    '/settings',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res) => {
      try {
        const updated = store.updateApplicationConfig(
          req.body,
          req.session!.userId,
          req.adminUser!.role
        );
        await makeClient.dispatch({
          action: 'update_application_settings',
          payload: { settings: updated },
        });
        res.json({ success: true, data: updated });
      } catch (err) {
        res.status(500).json({
          success: false,
          error: {
            code: 'SETTINGS_ERROR',
            details: err instanceof Error ? err.message : 'Update failed',
          },
        });
      }
    }
  );

  router.get('/channel', requireRole('moderator'), (_req, res) => {
    res.json({ success: true, data: store.getChannelConfig() });
  });

  router.patch('/channel', requireRole('admin'), (req: AuthenticatedRequest, res) => {
    const updated = store.updateChannelConfig(
      req.body,
      req.session!.userId,
      req.adminUser!.role
    );
    res.json({ success: true, data: updated });
  });

  router.post(
    '/channel/publish',
    requireRole('admin'),
    async (req: AuthenticatedRequest, res) => {
      const { campaignId, mode, updatePrevious } = req.body as {
        campaignId: string;
        mode: 'announcement' | 'results';
        updatePrevious?: boolean;
      };

      const channel = store.getChannelConfig();
      const campaign = store.getCampaignById(campaignId);
      if (!campaign) {
        res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', details: 'Campaign not found' },
        });
        return;
      }

      const leaderboard = store.getLeaderboard(campaignId, { limit: 5 });
      const topLines =
        leaderboard.items.length > 0
          ? leaderboard.items
              .map((item) => `${item.rank}. ${item.suggestionName} — ${item.totalRequests} requests`)
              .join('\n')
          : 'No submissions yet.';

      const template =
        mode === 'results' ? channel.resultsTemplate : channel.announcementTemplate;

      const text = template
        .replace(/\{\{campaign_title\}\}/g, campaign.title)
        .replace(/\{\{campaign_description\}\}/g, campaign.description)
        .replace(/\{\{top_results\}\}/g, topLines);

      try {
        const result = await publishToTelegramChannel({
          botToken: config.botToken,
          channelId: channel.channelId,
          text,
          miniAppUrl: channel.miniAppUrl || undefined,
          buttonText: campaign.submitButtonText || 'Open Mini App',
          editMessageId: updatePrevious ? channel.lastPublishedMessageId : null,
        });

        store.updateChannelConfig(
          { lastPublishedMessageId: result.messageId },
          req.session!.userId,
          req.adminUser!.role
        );
        res.json({ success: true, data: result });
      } catch (err) {
        res.status(502).json({
          success: false,
          error: {
            code: 'TELEGRAM_BOT_ERROR',
            details: err instanceof Error ? err.message : 'Failed to publish to channel',
          },
        });
      }
    }
  );

  router.get('/audit-logs', requireRole('admin'), (_req, res) => {
    res.json({ success: true, data: store.getAuditLogs() });
  });

  router.get('/export/csv', requireRole('moderator'), (req, res) => {
    const campaignId =
      typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    const csv = store.exportSubmissionsCsv(campaignId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="submissions.csv"');
    res.send(csv);
  });

  router.get('/export/json', requireRole('moderator'), (req, res) => {
    const campaignId =
      typeof req.query.campaignId === 'string' ? req.query.campaignId : undefined;
    const subs = store.getAdminSubmissions({ campaignId });
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', 'attachment; filename="submissions.json"');
    res.json({ exportedAt: new Date().toISOString(), count: subs.length, records: subs });
  });

  return router;
}
