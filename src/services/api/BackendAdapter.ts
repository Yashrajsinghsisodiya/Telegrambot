import type {
  AnalyticsSummary,
  ApplicationConfig,
  AuditLogEntry,
  CampaignConfig,
  ChannelConfig,
  FormValues,
  SubmissionRecord,
  TelegramUserContext,
  TemplateDefinition,
  UserRecord,
} from '@/types';
import type {
  AdminDashboardResponse,
  AuthSessionResponse,
  LeaderboardQuery,
  LeaderboardResponse,
  SubmitSuggestionResponse,
} from './apiTypes';

export interface BackendAdapter {
  readonly name: string;

  // Auth
  authenticateTelegram(params: {
    initData?: string;
    devUser?: TelegramUserContext;
  }): Promise<AuthSessionResponse>;
  logout(): Promise<void>;

  // Public
  getAppConfig(): Promise<ApplicationConfig>;
  getTemplates(): Promise<TemplateDefinition[]>;
  getCampaigns(): Promise<CampaignConfig[]>;
  getCampaign(campaignId: string): Promise<CampaignConfig>;
  submitSuggestion(
    campaignId: string,
    values: FormValues,
    idempotencyKey?: string
  ): Promise<SubmitSuggestionResponse>;
  getMySubmissions(campaignId?: string): Promise<SubmissionRecord[]>;
  getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardResponse>;

  // Voting
  castVote(
    campaignId: string,
    suggestionId: string,
    idempotencyKey?: string
  ): Promise<{ totalVotes: number }>;
  removeVote(campaignId: string, suggestionId: string): Promise<void>;

  // Admin
  getAdminDashboard(campaignId?: string): Promise<AdminDashboardResponse>;
  getAdminSubmissions(filters: {
    campaignId?: string;
    status?: string;
    search?: string;
  }): Promise<SubmissionRecord[]>;
  approveSubmission(submissionId: string): Promise<SubmissionRecord>;
  rejectSubmission(submissionId: string): Promise<SubmissionRecord>;
  editSubmission(
    submissionId: string,
    patch: {
      suggestionName?: string;
      category?: string | null;
      status?: 'pending' | 'approved' | 'rejected';
      isFeatured?: boolean;
    }
  ): Promise<SubmissionRecord>;
  deleteSubmission(submissionId: string): Promise<void>;
  mergeSuggestions(
    campaignId: string,
    sourceSuggestionIds: string[],
    targetSuggestionId: string
  ): Promise<void>;

  getAdminUsers(): Promise<UserRecord[]>;
  updateAdminUser(
    telegramUserId: string,
    patch: { status?: 'active' | 'blocked'; customSubmissionLimit?: number | null }
  ): Promise<UserRecord>;

  getAdminCampaigns(): Promise<CampaignConfig[]>;
  createCampaign(
    input: Omit<CampaignConfig, 'campaignId' | 'applicationId' | 'createdAt'>
  ): Promise<CampaignConfig>;
  updateCampaign(
    campaignId: string,
    patch: Partial<CampaignConfig>
  ): Promise<CampaignConfig>;
  deleteCampaign(campaignId: string): Promise<void>;

  updateAppSettings(patch: Partial<ApplicationConfig>): Promise<ApplicationConfig>;

  getChannelConfig(): Promise<ChannelConfig>;
  updateChannelConfig(patch: Partial<ChannelConfig>): Promise<ChannelConfig>;
  publishToChannel(params: {
    campaignId: string;
    mode: 'announcement' | 'results';
    updatePrevious?: boolean;
  }): Promise<{ messageId: number; chatId: string }>;

  getAnalytics(campaignId?: string): Promise<AnalyticsSummary>;
  getAuditLogs(): Promise<AuditLogEntry[]>;
  exportCsvUrl(campaignId?: string): string;
}
