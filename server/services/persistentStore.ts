import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import {
  DEFAULT_APPLICATION_CONFIG,
  INITIAL_CAMPAIGNS,
} from '../../src/config/templates/loaderRequests';
import type {
  ActivityItem,
  AdminRole,
  AdminUser,
  AnalyticsSummary,
  ApplicationConfig,
  AuditLogEntry,
  CampaignConfig,
  ChannelConfig,
  FormFieldSchema,
  FormValues,
  SubmissionRecord,
  SuggestionResult,
  TelegramUserContext,
  UserRecord,
  VoteRecord,
} from '../../src/types';

export interface StoredSuggestion {
  suggestionId: string;
  campaignId: string;
  suggestionName: string;
  normalizedName: string;
  category?: string;
  totalRequests: number;
  totalVotes: number;
  status: 'pending' | 'approved' | 'rejected';
  isFeatured: boolean;
  createdAt: string;
  lastSubmittedAt: string;
  submittedByUserId?: string;
  submittedByUsername?: string;
}

export interface DataStoreState {
  application: ApplicationConfig;
  campaigns: CampaignConfig[];
  submissions: SubmissionRecord[];
  suggestions: StoredSuggestion[];
  votes: VoteRecord[];
  users: UserRecord[];
  adminUsers: AdminUser[];
  auditLogs: AuditLogEntry[];
  channelConfig: ChannelConfig;
  idempotencyCache: Record<string, { status: number; body: unknown; createdAt: string }>;
}

export class StoreError extends Error {
  statusCode: number;
  code: string;
  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'StoreError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function normalizeSuggestionValue(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function validateFormValuesAgainstSchema(
  schema: FormFieldSchema[],
  values: FormValues
): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const field of schema) {
    const value = values[field.name];
    if (field.required) {
      if (field.type === 'checkbox' && value !== true) {
        errors[field.name] = `${field.label} is required`;
        continue;
      }
      if (field.type === 'multiselect' && (!Array.isArray(value) || value.length === 0)) {
        errors[field.name] = `Select at least one option for ${field.label}`;
        continue;
      }
      if (
        value === undefined ||
        value === null ||
        (typeof value === 'string' && value.trim().length === 0)
      ) {
        errors[field.name] = `${field.label} is required`;
        continue;
      }
    }

    if (typeof value === 'string' && value.trim().length > 0) {
      const trimmed = value.trim();
      if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
        errors[field.name] = 'Invalid email format';
      }
      if (field.type === 'url') {
        try {
          new URL(trimmed);
        } catch {
          errors[field.name] = 'Invalid URL format';
        }
      }
      if (field.validation?.minLength && trimmed.length < field.validation.minLength) {
        errors[field.name] = `Minimum ${field.validation.minLength} characters`;
      }
      if (field.validation?.maxLength && trimmed.length > field.validation.maxLength) {
        errors[field.name] = `Maximum ${field.validation.maxLength} characters`;
      }
      if (field.validation?.pattern) {
        const regex = new RegExp(field.validation.pattern);
        if (!regex.test(trimmed)) {
          errors[field.name] = field.validation.patternMessage || 'Invalid format';
        }
      }
    }

    if (field.type === 'number' && value !== '' && value !== undefined) {
      const num = Number(value);
      if (Number.isNaN(num)) {
        errors[field.name] = 'Must be a valid number';
      } else {
        if (field.validation?.min !== undefined && num < field.validation.min) {
          errors[field.name] = `Minimum value is ${field.validation.min}`;
        }
        if (field.validation?.max !== undefined && num > field.validation.max) {
          errors[field.name] = `Maximum value is ${field.validation.max}`;
        }
      }
    }
  }

  return errors;
}

export class PersistentStore {
  private filePath: string;
  private state: DataStoreState;

  constructor(filePath: string, initialAdminIds: string[] = []) {
    this.filePath = filePath;
    this.state = this.loadOrInitialize(initialAdminIds);
  }

  private loadOrInitialize(initialAdminIds: string[]): DataStoreState {
    if (fs.existsSync(this.filePath)) {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw) as DataStoreState;
      // Ensure any newly configured admin IDs exist
      for (let i = 0; i < initialAdminIds.length; i++) {
        const tgId = initialAdminIds[i];
        if (!parsed.adminUsers.some((a) => a.telegramUserId === tgId)) {
          parsed.adminUsers.push({
            adminId: `adm_${tgId}`,
            telegramUserId: tgId,
            role: i === 0 ? 'owner' : 'admin',
            permissions: ['*'],
            status: 'active',
          });
        }
      }
      return parsed;
    }

    const adminUsers: AdminUser[] = initialAdminIds.map((tgId, idx) => ({
      adminId: `adm_${tgId}`,
      telegramUserId: tgId,
      role: idx === 0 ? 'owner' : 'admin',
      permissions: ['*'],
      status: 'active',
    }));

    const initialState: DataStoreState = {
      application: structuredClone(DEFAULT_APPLICATION_CONFIG),
      campaigns: structuredClone(INITIAL_CAMPAIGNS),
      submissions: [],
      suggestions: [],
      votes: [],
      users: [],
      adminUsers,
      auditLogs: [],
      channelConfig: {
        botUsername: '',
        miniAppUrl: '',
        channelId: '',
        announcementTemplate:
          '🚀 {{campaign_title}}\n\n{{campaign_description}}\n\nTap below to participate!',
        resultsTemplate: '🏆 Live Leaderboard: {{campaign_title}}\n\n{{top_results}}',
        autoPostSubmissions: false,
        lastPublishedMessageId: null,
      },
      idempotencyCache: {},
    };

    this.state = initialState;
    this.persist();
    return initialState;
  }

  private persist(): void {
    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(this.state, null, 2), 'utf8');
    fs.renameSync(tmpPath, this.filePath);
  }

  getIdempotency(key: string) {
    return this.state.idempotencyCache[key] || null;
  }

  setIdempotency(key: string, status: number, body: unknown) {
    this.state.idempotencyCache[key] = {
      status,
      body,
      createdAt: new Date().toISOString(),
    };
    // Keep cache bounded to last 500 keys
    const keys = Object.keys(this.state.idempotencyCache);
    if (keys.length > 500) {
      delete this.state.idempotencyCache[keys[0]];
    }
    this.persist();
  }

  upsertUser(tgUser: TelegramUserContext): UserRecord {
    const id = String(tgUser.id);
    const now = new Date().toISOString();
    let user = this.state.users.find((u) => u.telegramUserId === id);
    if (!user) {
      user = {
        telegramUserId: id,
        username: tgUser.username,
        firstName: tgUser.firstName,
        lastName: tgUser.lastName,
        totalSubmissions: 0,
        totalVotes: 0,
        status: 'active',
        customSubmissionLimit: null,
        registeredAt: now,
        lastActiveAt: now,
      };
      this.state.users.push(user);
    } else {
      user.username = tgUser.username ?? user.username;
      user.firstName = tgUser.firstName ?? user.firstName;
      user.lastName = tgUser.lastName ?? user.lastName;
      user.lastActiveAt = now;
    }
    this.persist();
    return user;
  }

  getAdminByTelegramId(telegramUserId: string): AdminUser | undefined {
    return this.state.adminUsers.find(
      (a) => a.telegramUserId === telegramUserId && a.status === 'active'
    );
  }

  addAuditLog(
    actorId: string,
    actorRole: AdminRole | string,
    action: string,
    targetType: string,
    targetId: string,
    details?: Record<string, unknown>
  ): void {
    this.state.auditLogs.unshift({
      logId: `log_${crypto.randomUUID().slice(0, 8)}`,
      actorId,
      actorRole,
      action,
      targetType,
      targetId,
      details,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 1000) {
      this.state.auditLogs.length = 1000;
    }
    this.persist();
  }

  getApplicationConfig(): ApplicationConfig {
    return this.state.application;
  }

  updateApplicationConfig(
    patch: Partial<ApplicationConfig>,
    actorId: string,
    actorRole: string
  ): ApplicationConfig {
    this.state.application = {
      ...this.state.application,
      ...patch,
      branding: {
        ...this.state.application.branding,
        ...(patch.branding || {}),
      },
      resultsSettings: {
        ...this.state.application.resultsSettings,
        ...(patch.resultsSettings || {}),
      },
      interfaceConfig: patch.interfaceConfig
        ? {
            ...(this.state.application.interfaceConfig || {
              submitButtonLabel: 'Submit Suggestion',
              resultsButtonLabel: 'View Community Results',
              emptyLeaderboardTitle: 'No suggestions yet',
              emptyLeaderboardDescription:
                'Be the first to submit a request for this campaign.',
              showStatsSection: true,
              showActivitySection: true,
            }),
            ...patch.interfaceConfig,
          }
        : this.state.application.interfaceConfig,
    };
    this.addAuditLog(
      actorId,
      actorRole,
      'update_app_settings',
      'application',
      this.state.application.applicationId
    );
    return this.state.application;
  }

  getCampaigns(includeInactive = false): CampaignConfig[] {
    if (includeInactive) return this.state.campaigns;
    return this.state.campaigns.filter((c) => c.status === 'active');
  }

  getCampaignById(campaignId: string): CampaignConfig | undefined {
    return this.state.campaigns.find((c) => c.campaignId === campaignId);
  }

  createCampaign(
    input: Omit<CampaignConfig, 'campaignId' | 'applicationId' | 'createdAt'>,
    actorId: string,
    actorRole: string
  ): CampaignConfig {
    const campaign: CampaignConfig = {
      ...input,
      campaignId: `cmp_${crypto.randomUUID().slice(0, 8)}`,
      applicationId: this.state.application.applicationId,
      createdAt: new Date().toISOString(),
    };
    this.state.campaigns.push(campaign);
    this.addAuditLog(actorId, actorRole, 'create_campaign', 'campaign', campaign.campaignId, {
      title: campaign.title,
    });
    return campaign;
  }

  updateCampaign(
    campaignId: string,
    patch: Partial<CampaignConfig>,
    actorId: string,
    actorRole: string
  ): CampaignConfig {
    const idx = this.state.campaigns.findIndex((c) => c.campaignId === campaignId);
    if (idx < 0) throw new StoreError('Campaign not found', 404, 'NOT_FOUND');

    this.state.campaigns[idx] = {
      ...this.state.campaigns[idx],
      ...patch,
      campaignId,
    };
    this.addAuditLog(actorId, actorRole, 'update_campaign', 'campaign', campaignId);
    return this.state.campaigns[idx];
  }

  deleteCampaign(campaignId: string, actorId: string, actorRole: string): void {
    const idx = this.state.campaigns.findIndex((c) => c.campaignId === campaignId);
    if (idx < 0) throw new StoreError('Campaign not found', 404, 'NOT_FOUND');
    this.state.campaigns.splice(idx, 1);
    this.state.submissions = this.state.submissions.filter((s) => s.campaignId !== campaignId);
    this.state.suggestions = this.state.suggestions.filter((s) => s.campaignId !== campaignId);
    this.state.votes = this.state.votes.filter((v) => v.campaignId !== campaignId);
    this.addAuditLog(actorId, actorRole, 'delete_campaign', 'campaign', campaignId);
  }

  createSubmission(
    campaignId: string,
    tgUser: TelegramUserContext,
    values: FormValues
  ): { submission: SubmissionRecord; suggestion: SuggestionResult } {
    const campaign = this.getCampaignById(campaignId);
    if (!campaign) {
      throw new StoreError('Campaign not found', 404, 'CAMPAIGN_NOT_FOUND');
    }
    if (campaign.status !== 'active') {
      throw new StoreError('This campaign is not accepting submissions', 403, 'CAMPAIGN_CLOSED');
    }
    if (
      campaign.submissionLimits.closingDate &&
      new Date(campaign.submissionLimits.closingDate).getTime() < Date.now()
    ) {
      throw new StoreError('This campaign has passed its closing date', 403, 'CAMPAIGN_EXPIRED');
    }

    const user = this.upsertUser(tgUser);
    if (user.status === 'blocked') {
      throw new StoreError('Your account has been restricted from submitting', 403, 'USER_BLOCKED');
    }

    const fieldErrors = validateFormValuesAgainstSchema(campaign.formSchema, values);
    if (Object.keys(fieldErrors).length > 0) {
      throw new StoreError(
        `Validation failed: ${Object.values(fieldErrors).join(', ')}`,
        400,
        'VALIDATION_ERROR'
      );
    }

    const campaignSubmissions = this.state.submissions.filter(
      (s) => s.campaignId === campaignId
    );
    if (
      campaign.submissionLimits.maxTotal !== null &&
      campaignSubmissions.length >= campaign.submissionLimits.maxTotal
    ) {
      throw new StoreError(
        'Maximum total submissions reached for this campaign',
        409,
        'CAMPAIGN_LIMIT_REACHED'
      );
    }

    const effectiveUserLimit =
      user.customSubmissionLimit ?? campaign.submissionLimits.maxPerUser;
    if (effectiveUserLimit !== null) {
      const userCount = campaignSubmissions.filter(
        (s) => s.telegramUserId === user.telegramUserId
      ).length;
      if (userCount >= effectiveUserLimit) {
        throw new StoreError(
          `Submission limit reached (${effectiveUserLimit} per user)`,
          409,
          'USER_LIMIT_REACHED'
        );
      }
    }

    const primaryField =
      campaign.formSchema.find((f) => f.isPrimarySuggestionField) ?? campaign.formSchema[0];
    const categoryField = campaign.formSchema.find((f) => f.isCategoryField);

    const rawName = String(values[primaryField?.name ?? ''] ?? '').trim().replace(/\s+/g, ' ');
    if (!rawName) {
      throw new StoreError('Primary suggestion field cannot be empty', 400, 'EMPTY_SUGGESTION');
    }

    const normalized = normalizeSuggestionValue(rawName);
    const category = categoryField
      ? String(values[categoryField.name] ?? '').trim() || undefined
      : undefined;

    const existing = this.state.suggestions.find(
      (s) => s.campaignId === campaignId && s.normalizedName === normalized
    );

    if (existing && campaign.duplicateRule === 'block') {
      throw new StoreError(
        `"${existing.suggestionName}" has already been submitted`,
        409,
        'DUPLICATE_BLOCKED'
      );
    }

    const now = new Date().toISOString();
    const initialStatus =
      campaign.moderationMode === 'auto_approve' ? 'approved' : 'pending';

    let targetSuggestion: StoredSuggestion;
    if (existing && campaign.duplicateRule === 'merge') {
      existing.totalRequests += 1;
      existing.lastSubmittedAt = now;
      if (!existing.category && category) existing.category = category;
      targetSuggestion = existing;
    } else {
      targetSuggestion = {
        suggestionId: `sug_${crypto.randomUUID().slice(0, 8)}`,
        campaignId,
        suggestionName: rawName,
        normalizedName: normalized,
        category,
        totalRequests: 1,
        totalVotes: 0,
        status: initialStatus,
        isFeatured: false,
        createdAt: now,
        lastSubmittedAt: now,
        submittedByUserId: user.telegramUserId,
        submittedByUsername: user.username,
      };
      this.state.suggestions.push(targetSuggestion);
    }

    const submission: SubmissionRecord = {
      submissionId: `sub_${crypto.randomUUID().slice(0, 8)}`,
      campaignId,
      suggestionId: targetSuggestion.suggestionId,
      telegramUserId: user.telegramUserId,
      telegramUsername: user.username,
      suggestionName: rawName,
      normalizedValue: normalized,
      category,
      submissionData: values,
      status: initialStatus,
      createdAt: now,
    };

    this.state.submissions.unshift(submission);
    user.totalSubmissions += 1;
    user.lastActiveAt = now;
    this.persist();

    const ranked = this.getLeaderboard(campaignId, { limit: 1000 }, user.telegramUserId);
    const enriched =
      ranked.items.find((i) => i.suggestionId === targetSuggestion.suggestionId) ?? {
        suggestionId: targetSuggestion.suggestionId,
        campaignId,
        suggestionName: targetSuggestion.suggestionName,
        category: targetSuggestion.category,
        totalRequests: targetSuggestion.totalRequests,
        totalVotes: targetSuggestion.totalVotes,
        percentage: 100,
        rank: 1,
        status: targetSuggestion.status,
        isFeatured: targetSuggestion.isFeatured,
        createdAt: targetSuggestion.createdAt,
        lastSubmittedAt: targetSuggestion.lastSubmittedAt,
      };

    return { submission, suggestion: enriched };
  }

  getUserSubmissions(telegramUserId: string, campaignId?: string): SubmissionRecord[] {
    return this.state.submissions.filter(
      (s) =>
        s.telegramUserId === telegramUserId &&
        (!campaignId || s.campaignId === campaignId)
    );
  }

  getLeaderboard(
    campaignId: string,
    opts: {
      search?: string;
      category?: string;
      sort?: 'popular' | 'newest' | 'votes';
      page?: number;
      limit?: number;
    } = {},
    viewerUserId?: string
  ): {
    items: SuggestionResult[];
    totalItems: number;
    totalSubmissions: number;
    uniqueParticipants: number;
    page: number;
    totalPages: number;
    activity: ActivityItem[];
  } {
    const campaign = this.getCampaignById(campaignId);
    if (!campaign) {
      throw new StoreError('Campaign not found', 404, 'NOT_FOUND');
    }

    const campaignSuggestions = this.state.suggestions.filter(
      (s) => s.campaignId === campaignId && s.status !== 'rejected'
    );

    const visibleSuggestions = campaignSuggestions.filter((s) => {
      if (campaign.visibility === 'approved_only') return s.status === 'approved';
      return true;
    });

    const totalRequestsSum = visibleSuggestions.reduce(
      (sum, s) => sum + s.totalRequests,
      0
    );

    // Rank by popularity across visible suggestions
    const rankedByPopularity = [...visibleSuggestions]
      .sort((a, b) => b.totalRequests - a.totalRequests || b.totalVotes - a.totalVotes)
      .map((s, idx) => ({
        suggestion: s,
        rank: idx + 1,
        percentage:
          totalRequestsSum > 0
            ? Number(((s.totalRequests / totalRequestsSum) * 100).toFixed(1))
            : 0,
      }));

    const q = (opts.search || '').trim().toLowerCase();
    const cat = opts.category && opts.category !== 'all' ? opts.category : null;

    let filtered = rankedByPopularity.filter(({ suggestion }) => {
      if (cat && suggestion.category !== cat) return false;
      if (q && !suggestion.suggestionName.toLowerCase().includes(q)) return false;
      return true;
    });

    const sortMode = opts.sort || 'popular';
    if (sortMode === 'newest') {
      filtered = [...filtered].sort(
        (a, b) =>
          new Date(b.suggestion.createdAt).getTime() -
          new Date(a.suggestion.createdAt).getTime()
      );
    } else if (sortMode === 'votes') {
      filtered = [...filtered].sort(
        (a, b) => b.suggestion.totalVotes - a.suggestion.totalVotes
      );
    }

    const page = Math.max(1, opts.page || 1);
    const limit = Math.max(1, Math.min(100, opts.limit || 20));
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const slice = filtered.slice((page - 1) * limit, page * limit);

    const userVotes = viewerUserId
      ? new Set(
          this.state.votes
            .filter((v) => v.campaignId === campaignId && v.telegramUserId === viewerUserId)
            .map((v) => v.suggestionId)
        )
      : new Set<string>();

    const showIdentity =
      campaign.visibility !== 'aggregated_only' &&
      campaign.identityVisibility === 'visible';

    const items: SuggestionResult[] = slice.map(({ suggestion, rank, percentage }) => ({
      suggestionId: suggestion.suggestionId,
      campaignId: suggestion.campaignId,
      suggestionName: suggestion.suggestionName,
      category: suggestion.category,
      totalRequests: suggestion.totalRequests,
      totalVotes: campaign.votingConfig.publicResults ? suggestion.totalVotes : 0,
      percentage,
      rank,
      status: suggestion.status,
      isFeatured: suggestion.isFeatured,
      createdAt: suggestion.createdAt,
      lastSubmittedAt: suggestion.lastSubmittedAt,
      submittedBy: showIdentity
        ? suggestion.submittedByUsername
          ? `@${suggestion.submittedByUsername}`
          : suggestion.submittedByUserId
        : undefined,
      userHasVoted: userVotes.has(suggestion.suggestionId),
    }));

    const campaignSubs = this.state.submissions.filter(
      (s) => s.campaignId === campaignId
    );
    const uniqueUsers = new Set(campaignSubs.map((s) => s.telegramUserId));

    const activity: ActivityItem[] = campaignSubs.slice(0, 6).map((s) => ({
      id: s.submissionId,
      type: 'submission',
      title: `Requested "${s.suggestionName}"`,
      actorLabel: showIdentity
        ? s.telegramUsername
          ? `@${s.telegramUsername}`
          : `User ${s.telegramUserId}`
        : 'Community Member',
      timestamp: new Date(s.createdAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      }),
    }));

    return {
      items,
      totalItems,
      totalSubmissions: campaignSubs.length,
      uniqueParticipants: uniqueUsers.size,
      page,
      totalPages,
      activity,
    };
  }

  castVote(
    campaignId: string,
    suggestionId: string,
    tgUser: TelegramUserContext
  ): { vote: VoteRecord; totalVotes: number } {
    const campaign = this.getCampaignById(campaignId);
    if (!campaign) throw new StoreError('Campaign not found', 404, 'NOT_FOUND');
    if (!campaign.votingConfig.enabled) {
      throw new StoreError('Voting is disabled for this campaign', 403, 'VOTING_DISABLED');
    }

    const now = Date.now();
    if (
      campaign.votingConfig.startDate &&
      new Date(campaign.votingConfig.startDate).getTime() > now
    ) {
      throw new StoreError('Voting has not started yet', 403, 'VOTING_NOT_STARTED');
    }
    if (
      campaign.votingConfig.endDate &&
      new Date(campaign.votingConfig.endDate).getTime() < now
    ) {
      throw new StoreError('Voting has ended', 403, 'VOTING_ENDED');
    }

    const suggestion = this.state.suggestions.find(
      (s) => s.suggestionId === suggestionId && s.campaignId === campaignId
    );
    if (!suggestion) {
      throw new StoreError(
        'Suggestion not found in this campaign',
        404,
        'SUGGESTION_NOT_FOUND'
      );
    }

    const user = this.upsertUser(tgUser);
    if (user.status === 'blocked') {
      throw new StoreError('Your account is blocked from voting', 403, 'USER_BLOCKED');
    }

    const existingSameVote = this.state.votes.find(
      (v) =>
        v.campaignId === campaignId &&
        v.suggestionId === suggestionId &&
        v.telegramUserId === user.telegramUserId
    );
    if (existingSameVote) {
      throw new StoreError('You have already voted for this suggestion', 409, 'ALREADY_VOTED');
    }

    const existingCampaignVotes = this.state.votes.filter(
      (v) => v.campaignId === campaignId && v.telegramUserId === user.telegramUserId
    );

    if (
      campaign.votingConfig.onePerUser &&
      !campaign.votingConfig.allowMultiple &&
      existingCampaignVotes.length > 0
    ) {
      if (!campaign.votingConfig.allowChange) {
        throw new StoreError(
          'Only one vote per user is allowed and vote changes are disabled',
          409,
          'VOTE_CHANGE_DISABLED'
        );
      }
      // Remove previous vote in this campaign
      for (const oldVote of existingCampaignVotes) {
        this.state.votes = this.state.votes.filter((v) => v.voteId !== oldVote.voteId);
        const oldSug = this.state.suggestions.find(
          (s) => s.suggestionId === oldVote.suggestionId
        );
        if (oldSug && oldSug.totalVotes > 0) {
          oldSug.totalVotes -= 1;
        }
        if (user.totalVotes > 0) user.totalVotes -= 1;
      }
    }

    const vote: VoteRecord = {
      voteId: `vote_${crypto.randomUUID().slice(0, 8)}`,
      campaignId,
      suggestionId,
      telegramUserId: user.telegramUserId,
      createdAt: new Date().toISOString(),
    };
    this.state.votes.push(vote);
    suggestion.totalVotes += 1;
    user.totalVotes += 1;
    this.persist();

    return { vote, totalVotes: suggestion.totalVotes };
  }

  removeVoteBySuggestion(
    campaignId: string,
    suggestionId: string,
    telegramUserId: string
  ): void {
    const idx = this.state.votes.findIndex(
      (v) =>
        v.campaignId === campaignId &&
        v.suggestionId === suggestionId &&
        v.telegramUserId === telegramUserId
    );
    if (idx < 0) {
      throw new StoreError('Vote not found', 404, 'VOTE_NOT_FOUND');
    }
    this.state.votes.splice(idx, 1);
    const sug = this.state.suggestions.find((s) => s.suggestionId === suggestionId);
    if (sug && sug.totalVotes > 0) sug.totalVotes -= 1;
    const user = this.state.users.find((u) => u.telegramUserId === telegramUserId);
    if (user && user.totalVotes > 0) user.totalVotes -= 1;
    this.persist();
  }

  removeVoteById(voteId: string, telegramUserId: string): void {
    const idx = this.state.votes.findIndex(
      (v) => v.voteId === voteId && v.telegramUserId === telegramUserId
    );
    if (idx < 0) throw new StoreError('Vote not found', 404, 'VOTE_NOT_FOUND');
    const [removed] = this.state.votes.splice(idx, 1);
    const sug = this.state.suggestions.find(
      (s) => s.suggestionId === removed.suggestionId
    );
    if (sug && sug.totalVotes > 0) sug.totalVotes -= 1;
    const user = this.state.users.find((u) => u.telegramUserId === telegramUserId);
    if (user && user.totalVotes > 0) user.totalVotes -= 1;
    this.persist();
  }

  // --- Admin Operations ---

  getAdminSubmissions(filters: {
    campaignId?: string;
    status?: string;
    search?: string;
  }) {
    const q = (filters.search || '').trim().toLowerCase();
    return this.state.submissions.filter((s) => {
      if (filters.campaignId && filters.campaignId !== 'all' && s.campaignId !== filters.campaignId)
        return false;
      if (filters.status && filters.status !== 'all' && s.status !== filters.status)
        return false;
      if (q && !s.suggestionName.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  moderateSubmission(
    submissionId: string,
    status: 'approved' | 'rejected',
    actorId: string,
    actorRole: string
  ): SubmissionRecord {
    const sub = this.state.submissions.find((s) => s.submissionId === submissionId);
    if (!sub) throw new StoreError('Submission not found', 404, 'NOT_FOUND');
    sub.status = status;

    const sug = this.state.suggestions.find((x) => x.suggestionId === sub.suggestionId);
    if (sug) {
      sug.status = status;
    }

    this.addAuditLog(
      actorId,
      actorRole,
      status === 'approved' ? 'admin_approve' : 'admin_reject',
      'submission',
      submissionId
    );
    return sub;
  }

  editSubmission(
    submissionId: string,
    patch: {
      suggestionName?: string;
      category?: string | null;
      status?: 'pending' | 'approved' | 'rejected';
      isFeatured?: boolean;
    },
    actorId: string,
    actorRole: string
  ): SubmissionRecord {
    const sub = this.state.submissions.find((s) => s.submissionId === submissionId);
    if (!sub) throw new StoreError('Submission not found', 404, 'NOT_FOUND');

    if (patch.suggestionName) {
      sub.suggestionName = patch.suggestionName.trim();
      sub.normalizedValue = normalizeSuggestionValue(patch.suggestionName);
    }
    if (patch.category !== undefined) {
      sub.category = patch.category || undefined;
    }
    if (patch.status) {
      sub.status = patch.status;
    }

    const sug = this.state.suggestions.find((x) => x.suggestionId === sub.suggestionId);
    if (sug) {
      if (patch.suggestionName) {
        sug.suggestionName = patch.suggestionName.trim();
        sug.normalizedName = normalizeSuggestionValue(patch.suggestionName);
      }
      if (patch.category !== undefined) {
        sug.category = patch.category || undefined;
      }
      if (patch.status) {
        sug.status = patch.status;
      }
      if (patch.isFeatured !== undefined) {
        sug.isFeatured = patch.isFeatured;
      }
    }

    this.addAuditLog(actorId, actorRole, 'admin_edit_submission', 'submission', submissionId, patch);
    return sub;
  }

  deleteSubmission(submissionId: string, actorId: string, actorRole: string): void {
    const idx = this.state.submissions.findIndex((s) => s.submissionId === submissionId);
    if (idx < 0) throw new StoreError('Submission not found', 404, 'NOT_FOUND');
    const [removed] = this.state.submissions.splice(idx, 1);

    const sug = this.state.suggestions.find((x) => x.suggestionId === removed.suggestionId);
    if (sug) {
      sug.totalRequests = Math.max(0, sug.totalRequests - 1);
      if (sug.totalRequests === 0) {
        this.state.suggestions = this.state.suggestions.filter(
          (x) => x.suggestionId !== sug.suggestionId
        );
        this.state.votes = this.state.votes.filter(
          (v) => v.suggestionId !== sug.suggestionId
        );
      }
    }
    this.addAuditLog(actorId, actorRole, 'delete_submission', 'submission', submissionId);
  }

  mergeSuggestions(
    campaignId: string,
    sourceSuggestionIds: string[],
    targetSuggestionId: string,
    actorId: string,
    actorRole: string
  ): StoredSuggestion {
    const target = this.state.suggestions.find(
      (s) => s.suggestionId === targetSuggestionId && s.campaignId === campaignId
    );
    if (!target) throw new StoreError('Target suggestion not found', 404, 'NOT_FOUND');

    const sources = this.state.suggestions.filter(
      (s) =>
        s.campaignId === campaignId &&
        sourceSuggestionIds.includes(s.suggestionId) &&
        s.suggestionId !== targetSuggestionId
    );
    if (sources.length === 0) {
      throw new StoreError('No valid source suggestions to merge', 400, 'INVALID_MERGE');
    }

    const sourceIdSet = new Set(sources.map((s) => s.suggestionId));
    for (const sub of this.state.submissions) {
      if (sourceIdSet.has(sub.suggestionId)) {
        sub.suggestionId = target.suggestionId;
        sub.suggestionName = target.suggestionName;
        sub.normalizedValue = target.normalizedName;
      }
    }

    // Reassign votes without duplicating same-user votes on target
    const targetVoterIds = new Set(
      this.state.votes
        .filter((v) => v.suggestionId === target.suggestionId)
        .map((v) => v.telegramUserId)
    );
    const remainingVotes: VoteRecord[] = [];
    for (const vote of this.state.votes) {
      if (sourceIdSet.has(vote.suggestionId)) {
        if (!targetVoterIds.has(vote.telegramUserId)) {
          vote.suggestionId = target.suggestionId;
          targetVoterIds.add(vote.telegramUserId);
          remainingVotes.push(vote);
        }
      } else {
        remainingVotes.push(vote);
      }
    }
    this.state.votes = remainingVotes;

    for (const src of sources) {
      target.totalRequests += src.totalRequests;
    }
    target.totalVotes = this.state.votes.filter(
      (v) => v.suggestionId === target.suggestionId
    ).length;

    this.state.suggestions = this.state.suggestions.filter(
      (s) => !sourceIdSet.has(s.suggestionId)
    );

    this.addAuditLog(actorId, actorRole, 'merge_suggestions', 'suggestion', targetSuggestionId, {
      merged: sourceSuggestionIds,
    });
    return target;
  }

  getUsers(): UserRecord[] {
    return this.state.users;
  }

  updateUser(
    telegramUserId: string,
    patch: { status?: 'active' | 'blocked'; customSubmissionLimit?: number | null },
    actorId: string,
    actorRole: string
  ): UserRecord {
    const user = this.state.users.find((u) => u.telegramUserId === telegramUserId);
    if (!user) throw new StoreError('User not found', 404, 'NOT_FOUND');
    if (patch.status) user.status = patch.status;
    if (patch.customSubmissionLimit !== undefined) {
      user.customSubmissionLimit = patch.customSubmissionLimit;
    }
    this.addAuditLog(actorId, actorRole, 'update_user', 'user', telegramUserId, patch);
    return user;
  }

  getAnalytics(campaignId?: string): AnalyticsSummary {
    const subs = campaignId && campaignId !== 'all'
      ? this.state.submissions.filter((s) => s.campaignId === campaignId)
      : this.state.submissions;
    const sugs = campaignId && campaignId !== 'all'
      ? this.state.suggestions.filter((s) => s.campaignId === campaignId)
      : this.state.suggestions;
    const votes = campaignId && campaignId !== 'all'
      ? this.state.votes.filter((v) => v.campaignId === campaignId)
      : this.state.votes;

    const pendingSubmissions = subs.filter((s) => s.status === 'pending').length;
    const approvedSuggestions = sugs.filter((s) => s.status === 'approved').length;
    const rejectedSuggestions = sugs.filter((s) => s.status === 'rejected').length;
    const decided = approvedSuggestions + rejectedSuggestions;

    const dailyMap = new Map<string, { submissions: number; votes: number }>();
    for (const s of subs) {
      const day = s.createdAt.slice(0, 10);
      const entry = dailyMap.get(day) || { submissions: 0, votes: 0 };
      entry.submissions += 1;
      dailyMap.set(day, entry);
    }
    for (const v of votes) {
      const day = v.createdAt.slice(0, 10);
      const entry = dailyMap.get(day) || { submissions: 0, votes: 0 };
      entry.votes += 1;
      dailyMap.set(day, entry);
    }

    const dailyParticipation = Array.from(dailyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, counts]) => ({ date, ...counts }));

    const campaignBreakdown = this.state.campaigns.map((c) => ({
      campaignId: c.campaignId,
      title: c.title,
      submissions: this.state.submissions.filter((s) => s.campaignId === c.campaignId).length,
      votes: this.state.votes.filter((v) => v.campaignId === c.campaignId).length,
    }));

    return {
      totalUsers: this.state.users.length,
      totalSubmissions: subs.length,
      totalCampaigns: this.state.campaigns.length,
      activeCampaigns: this.state.campaigns.filter((c) => c.status === 'active').length,
      pendingSubmissions,
      approvedSuggestions,
      rejectedSuggestions,
      totalVotes: votes.length,
      approvalRate: decided > 0 ? Number(((approvedSuggestions / decided) * 100).toFixed(1)) : 0,
      rejectionRate: decided > 0 ? Number(((rejectedSuggestions / decided) * 100).toFixed(1)) : 0,
      dailyParticipation,
      campaignBreakdown,
    };
  }

  getAuditLogs(): AuditLogEntry[] {
    return this.state.auditLogs;
  }

  getChannelConfig(): ChannelConfig {
    return this.state.channelConfig;
  }

  updateChannelConfig(
    patch: Partial<ChannelConfig>,
    actorId: string,
    actorRole: string
  ): ChannelConfig {
    this.state.channelConfig = {
      ...this.state.channelConfig,
      ...patch,
    };
    this.addAuditLog(actorId, actorRole, 'update_channel_config', 'channel', 'default');
    return this.state.channelConfig;
  }

  exportSubmissionsCsv(campaignId?: string): string {
    const subs = this.getAdminSubmissions({ campaignId });
    const header = [
      'submission_id',
      'campaign_id',
      'suggestion_name',
      'category',
      'status',
      'telegram_user_id',
      'telegram_username',
      'created_at',
    ];
    const escape = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const rows = subs.map((s) =>
      [
        s.submissionId,
        s.campaignId,
        s.suggestionName,
        s.category || '',
        s.status,
        s.telegramUserId,
        s.telegramUsername || '',
        s.createdAt,
      ]
        .map(escape)
        .join(',')
    );
    return [header.join(','), ...rows].join('\n');
  }
}
