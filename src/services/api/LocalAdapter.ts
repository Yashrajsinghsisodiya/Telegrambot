import {
  DEFAULT_APPLICATION_CONFIG,
  INITIAL_CAMPAIGNS,
} from '@/config/templates/loaderRequests';
import { CAMPAIGN_TEMPLATES } from '@/config/templates/presets';
import type {
  AnalyticsSummary,
  ApplicationConfig,
  AuditLogEntry,
  CampaignConfig,
  ChannelConfig,
  FormValues,
  SubmissionRecord,
  SuggestionResult,
  TelegramUserContext,
  TemplateDefinition,
  UserRecord,
  VoteRecord,
} from '@/types';
import type {
  AdminDashboardResponse,
  AuthSessionResponse,
  LeaderboardQuery,
  LeaderboardResponse,
  SubmitSuggestionResponse,
} from './apiTypes';
import type { BackendAdapter } from './BackendAdapter';
import { ApiError } from './ProxyAdapter';

interface LocalState {
  application: ApplicationConfig;
  campaigns: CampaignConfig[];
  submissions: SubmissionRecord[];
  suggestions: SuggestionResult[];
  votes: VoteRecord[];
  users: UserRecord[];
  auditLogs: AuditLogEntry[];
  channelConfig: ChannelConfig;
}

const STORAGE_KEY = 'tma_local_datastore_v1';

export class LocalAdapter implements BackendAdapter {
  readonly name = 'local';
  private currentUser: TelegramUserContext | null = null;

  private loadState(): LocalState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as LocalState;
    } catch {
      // Fallback to clean initial state
    }
    const initial: LocalState = {
      application: structuredClone(DEFAULT_APPLICATION_CONFIG),
      campaigns: structuredClone(INITIAL_CAMPAIGNS),
      submissions: [],
      suggestions: [],
      votes: [],
      users: [],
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
    };
    this.saveState(initial);
    return initial;
  }

  private saveState(state: LocalState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }

  async authenticateTelegram(params: {
    initData?: string;
    devUser?: TelegramUserContext;
  }): Promise<AuthSessionResponse> {
    const user = params.devUser || {
      id: 100000001,
      firstName: 'Preview',
      username: 'preview_user',
    };
    this.currentUser = user;
    return {
      token: 'local-dev-token',
      user,
      isAdmin: true,
      adminRole: 'owner',
      expiresInSeconds: 3600,
      isDevSession: true,
    };
  }

  async logout(): Promise<void> {
    this.currentUser = null;
  }

  async getAppConfig(): Promise<ApplicationConfig> {
    return this.loadState().application;
  }

  async getTemplates(): Promise<TemplateDefinition[]> {
    return CAMPAIGN_TEMPLATES;
  }

  async getCampaigns(): Promise<CampaignConfig[]> {
    return this.loadState().campaigns.filter((c) => c.status === 'active');
  }

  async getCampaign(campaignId: string): Promise<CampaignConfig> {
    const found = this.loadState().campaigns.find((c) => c.campaignId === campaignId);
    if (!found) throw new ApiError('Campaign not found', 404, 'NOT_FOUND');
    return found;
  }

  async submitSuggestion(
    campaignId: string,
    values: FormValues
  ): Promise<SubmitSuggestionResponse> {
    const state = this.loadState();
    const campaign = state.campaigns.find((c) => c.campaignId === campaignId);
    if (!campaign) throw new ApiError('Campaign not found', 404, 'NOT_FOUND');

    const primaryField =
      campaign.formSchema.find((f) => f.isPrimarySuggestionField) ?? campaign.formSchema[0];
    const categoryField = campaign.formSchema.find((f) => f.isCategoryField);
    const rawName = String(values[primaryField?.name ?? ''] ?? '').trim();
    const normalized = rawName.replace(/\s+/g, ' ').toLowerCase();
    const category = categoryField ? String(values[categoryField.name] ?? '') || undefined : undefined;
    const now = new Date().toISOString();
    const status = campaign.moderationMode === 'auto_approve' ? 'approved' : 'pending';

    let sug = state.suggestions.find(
      (s) => s.campaignId === campaignId && s.normalizedName === normalized
    );
    if (sug && campaign.duplicateRule === 'block') {
      throw new ApiError(`"${sug.suggestionName}" already exists`, 409, 'DUPLICATE_BLOCKED');
    }
    if (sug && campaign.duplicateRule === 'merge') {
      sug.totalRequests += 1;
      sug.lastSubmittedAt = now;
    } else {
      sug = {
        suggestionId: `sug_${Date.now()}`,
        campaignId,
        suggestionName: rawName,
        normalizedName: normalized,
        category,
        totalRequests: 1,
        totalVotes: 0,
        percentage: 100,
        rank: state.suggestions.length + 1,
        status,
        createdAt: now,
        lastSubmittedAt: now,
      };
      state.suggestions.push(sug);
    }

    const sub: SubmissionRecord = {
      submissionId: `sub_${Date.now()}`,
      campaignId,
      suggestionId: sug.suggestionId,
      telegramUserId: String(this.currentUser?.id ?? 100000001),
      telegramUsername: this.currentUser?.username,
      suggestionName: rawName,
      normalizedValue: normalized,
      category,
      submissionData: values,
      status,
      createdAt: now,
    };
    state.submissions.unshift(sub);
    this.saveState(state);
    return { submission: sub, suggestion: sug };
  }

  async getMySubmissions(campaignId?: string): Promise<SubmissionRecord[]> {
    const uid = String(this.currentUser?.id ?? 100000001);
    return this.loadState().submissions.filter(
      (s) => s.telegramUserId === uid && (!campaignId || s.campaignId === campaignId)
    );
  }

  async getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardResponse> {
    const state = this.loadState();
    const list = state.suggestions.filter(
      (s) => s.campaignId === query.campaignId && s.status !== 'rejected'
    );
    const total = list.reduce((acc, s) => acc + s.totalRequests, 0);
    const ranked = [...list]
      .sort((a, b) => b.totalRequests - a.totalRequests)
      .map((s, idx) => ({
        ...s,
        rank: idx + 1,
        percentage: total > 0 ? Number(((s.totalRequests / total) * 100).toFixed(1)) : 0,
      }));
    const subs = state.submissions.filter((s) => s.campaignId === query.campaignId);
    return {
      items: ranked,
      totalItems: ranked.length,
      totalSubmissions: subs.length,
      uniqueParticipants: new Set(subs.map((s) => s.telegramUserId)).size,
      page: 1,
      totalPages: 1,
      activity: [],
    };
  }

  async castVote(campaignId: string, suggestionId: string) {
    const state = this.loadState();
    const sug = state.suggestions.find(
      (s) => s.campaignId === campaignId && s.suggestionId === suggestionId
    );
    if (!sug) throw new ApiError('Suggestion not found', 404, 'NOT_FOUND');
    sug.totalVotes += 1;
    this.saveState(state);
    return { totalVotes: sug.totalVotes };
  }

  async removeVote(campaignId: string, suggestionId: string): Promise<void> {
    const state = this.loadState();
    const sug = state.suggestions.find(
      (s) => s.campaignId === campaignId && s.suggestionId === suggestionId
    );
    if (sug && sug.totalVotes > 0) sug.totalVotes -= 1;
    this.saveState(state);
  }

  async getAdminDashboard(campaignId?: string): Promise<AdminDashboardResponse> {
    const analytics = await this.getAnalytics(campaignId);
    return { analytics, recentSubmissions: this.loadState().submissions.slice(0, 8) };
  }

  async getAdminSubmissions(): Promise<SubmissionRecord[]> {
    return this.loadState().submissions;
  }

  async approveSubmission(submissionId: string): Promise<SubmissionRecord> {
    const state = this.loadState();
    const sub = state.submissions.find((s) => s.submissionId === submissionId);
    if (!sub) throw new ApiError('Not found', 404, 'NOT_FOUND');
    sub.status = 'approved';
    this.saveState(state);
    return sub;
  }

  async rejectSubmission(submissionId: string): Promise<SubmissionRecord> {
    const state = this.loadState();
    const sub = state.submissions.find((s) => s.submissionId === submissionId);
    if (!sub) throw new ApiError('Not found', 404, 'NOT_FOUND');
    sub.status = 'rejected';
    this.saveState(state);
    return sub;
  }

  async editSubmission(submissionId: string, patch: { suggestionName?: string; category?: string | null; status?: 'pending' | 'approved' | 'rejected'; isFeatured?: boolean }): Promise<SubmissionRecord> {
    const state = this.loadState();
    const sub = state.submissions.find((s) => s.submissionId === submissionId);
    if (!sub) throw new ApiError('Not found', 404, 'NOT_FOUND');
    if (patch.suggestionName) sub.suggestionName = patch.suggestionName;
    if (patch.category !== undefined) sub.category = patch.category || undefined;
    if (patch.status) sub.status = patch.status;
    this.saveState(state);
    return sub;
  }

  async deleteSubmission(submissionId: string): Promise<void> {
    const state = this.loadState();
    state.submissions = state.submissions.filter((s) => s.submissionId !== submissionId);
    this.saveState(state);
  }

  async mergeSuggestions(): Promise<void> {
    // Handled by server in proxy mode
  }

  async getAdminUsers(): Promise<UserRecord[]> {
    return this.loadState().users;
  }

  async updateAdminUser(telegramUserId: string, patch: { status?: 'active' | 'blocked'; customSubmissionLimit?: number | null }): Promise<UserRecord> {
    const state = this.loadState();
    const user = state.users.find((u) => u.telegramUserId === telegramUserId);
    if (!user) throw new ApiError('Not found', 404, 'NOT_FOUND');
    if (patch.status) user.status = patch.status;
    if (patch.customSubmissionLimit !== undefined) user.customSubmissionLimit = patch.customSubmissionLimit;
    this.saveState(state);
    return user;
  }

  async getAdminCampaigns(): Promise<CampaignConfig[]> {
    return this.loadState().campaigns;
  }

  async createCampaign(input: Omit<CampaignConfig, 'campaignId' | 'applicationId' | 'createdAt'>): Promise<CampaignConfig> {
    const state = this.loadState();
    const created: CampaignConfig = {
      ...input,
      campaignId: `cmp_${Date.now()}`,
      applicationId: state.application.applicationId,
      createdAt: new Date().toISOString(),
    };
    state.campaigns.push(created);
    this.saveState(state);
    return created;
  }

  async updateCampaign(campaignId: string, patch: Partial<CampaignConfig>): Promise<CampaignConfig> {
    const state = this.loadState();
    const idx = state.campaigns.findIndex((c) => c.campaignId === campaignId);
    if (idx < 0) throw new ApiError('Not found', 404, 'NOT_FOUND');
    state.campaigns[idx] = { ...state.campaigns[idx], ...patch, campaignId };
    this.saveState(state);
    return state.campaigns[idx];
  }

  async deleteCampaign(campaignId: string): Promise<void> {
    const state = this.loadState();
    state.campaigns = state.campaigns.filter((c) => c.campaignId !== campaignId);
    this.saveState(state);
  }

  async updateAppSettings(patch: Partial<ApplicationConfig>): Promise<ApplicationConfig> {
    const state = this.loadState();
    state.application = { ...state.application, ...patch };
    this.saveState(state);
    return state.application;
  }

  async getChannelConfig(): Promise<ChannelConfig> {
    return this.loadState().channelConfig;
  }

  async updateChannelConfig(patch: Partial<ChannelConfig>): Promise<ChannelConfig> {
    const state = this.loadState();
    state.channelConfig = { ...state.channelConfig, ...patch };
    this.saveState(state);
    return state.channelConfig;
  }

  async publishToChannel(): Promise<{ messageId: number; chatId: string }> {
    throw new ApiError('Channel publishing requires the backend server', 400, 'SERVER_REQUIRED');
  }

  async getAnalytics(_campaignId?: string): Promise<AnalyticsSummary> {
    const state = this.loadState();
    return {
      totalUsers: state.users.length,
      totalSubmissions: state.submissions.length,
      totalCampaigns: state.campaigns.length,
      activeCampaigns: state.campaigns.filter((c) => c.status === 'active').length,
      pendingSubmissions: state.submissions.filter((s) => s.status === 'pending').length,
      approvedSuggestions: state.suggestions.filter((s) => s.status === 'approved').length,
      rejectedSuggestions: state.suggestions.filter((s) => s.status === 'rejected').length,
      totalVotes: state.votes.length,
      approvalRate: 0,
      rejectionRate: 0,
      dailyParticipation: [],
      campaignBreakdown: [],
    };
  }

  async getAuditLogs(): Promise<AuditLogEntry[]> {
    return this.loadState().auditLogs;
  }

  exportCsvUrl(): string {
    return '#';
  }
}
