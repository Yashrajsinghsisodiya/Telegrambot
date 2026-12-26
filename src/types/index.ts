export type ThemeMode = 'light' | 'dark' | 'system';

export type FormFieldType =
  | 'text'
  | 'textarea'
  | 'select'
  | 'multiselect'
  | 'single_select'
  | 'number'
  | 'email'
  | 'url'
  | 'checkbox'
  | 'radio'
  | 'date'
  | 'category';

export interface FieldValidation {
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  pattern?: string;
  patternMessage?: string;
}

export interface FieldOption {
  label: string;
  value: string;
}

export interface FormFieldSchema {
  id: string;
  name: string;
  label: string;
  type: FormFieldType;
  placeholder?: string;
  helperText?: string;
  required?: boolean;
  options?: FieldOption[];
  validation?: FieldValidation;
  defaultValue?: string | number | boolean | string[];
  isPrimarySuggestionField?: boolean;
  isCategoryField?: boolean;
}

export type VisibilityMode = 'all' | 'approved_only' | 'aggregated_only';
export type IdentityVisibility = 'hidden' | 'visible';
export type ModerationMode = 'auto_approve' | 'manual';
export type DuplicateRule = 'merge' | 'block' | 'allow';
export type CampaignStatus = 'active' | 'paused' | 'closed';

export interface VotingConfig {
  enabled: boolean;
  onePerUser: boolean;
  allowChange: boolean;
  allowMultiple: boolean;
  anonymous: boolean;
  publicResults: boolean;
  startDate?: string | null;
  endDate?: string | null;
}

export interface SubmissionLimits {
  maxPerUser: number | null;
  maxTotal: number | null;
  closingDate: string | null;
}

export interface CampaignConfig {
  campaignId: string;
  applicationId: string;
  title: string;
  description: string;
  badgeText?: string;
  submitButtonText: string;
  formSchema: FormFieldSchema[];
  visibility: VisibilityMode;
  identityVisibility: IdentityVisibility;
  moderationMode: ModerationMode;
  duplicateRule: DuplicateRule;
  votingConfig: VotingConfig;
  submissionLimits: SubmissionLimits;
  status: CampaignStatus;
  createdAt: string;
}

export interface ApplicationBranding {
  logoText: string;
  logoUrl?: string;
  icon?: string;
  primaryColor: string;
  secondaryColor: string;
  backgroundColor?: string;
  theme: ThemeMode;
  footerText: string;
}

export interface ApplicationInterfaceConfig {
  submitButtonLabel: string;
  resultsButtonLabel: string;
  emptyLeaderboardTitle: string;
  emptyLeaderboardDescription: string;
  showStatsSection: boolean;
  showActivitySection: boolean;
}

export interface ApplicationConfig {
  applicationId: string;
  applicationName: string;
  description: string;
  welcomeMessage: string;
  defaultLanguage: string;
  activeTemplateId: string;
  branding: ApplicationBranding;
  interfaceConfig?: ApplicationInterfaceConfig;
  resultsSettings: {
    showCounts: boolean;
    showPercentages: boolean;
    showDates: boolean;
    showApprovalStatus: boolean;
    defaultSort: 'popular' | 'newest';
    refreshIntervalSeconds: number;
  };
}

export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

export interface SuggestionResult {
  suggestionId: string;
  campaignId: string;
  suggestionName: string;
  normalizedName?: string;
  category?: string;
  totalRequests: number;
  totalVotes: number;
  percentage: number;
  rank: number;
  status: SuggestionStatus;
  isFeatured?: boolean;
  createdAt: string;
  lastSubmittedAt: string;
  submittedBy?: string;
  userHasVoted?: boolean;
}

export interface SubmissionRecord {
  submissionId: string;
  campaignId: string;
  suggestionId: string;
  telegramUserId: string;
  telegramUsername?: string;
  suggestionName: string;
  normalizedValue: string;
  category?: string;
  submissionData: FormValues;
  status: SuggestionStatus;
  createdAt: string;
}

export interface VoteRecord {
  voteId: string;
  campaignId: string;
  suggestionId: string;
  telegramUserId: string;
  createdAt: string;
}

export type UserAccountStatus = 'active' | 'blocked';

export interface UserRecord {
  telegramUserId: string;
  username?: string;
  firstName: string;
  lastName?: string;
  totalSubmissions: number;
  totalVotes: number;
  status: UserAccountStatus;
  customSubmissionLimit?: number | null;
  registeredAt: string;
  lastActiveAt: string;
}

export type AdminRole = 'owner' | 'admin' | 'moderator';

export interface AdminUser {
  adminId: string;
  telegramUserId: string;
  role: AdminRole;
  permissions: string[];
  status: 'active' | 'disabled';
}

export interface ActivityItem {
  id: string;
  type: 'submission' | 'approval' | 'vote';
  title: string;
  actorLabel: string;
  timestamp: string;
}

export interface AuditLogEntry {
  logId: string;
  actorId: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

export interface ChannelConfig {
  botUsername: string;
  miniAppUrl: string;
  channelId: string;
  announcementTemplate: string;
  resultsTemplate: string;
  autoPostSubmissions: boolean;
  lastPublishedMessageId?: number | null;
}

export interface AnalyticsSummary {
  totalUsers: number;
  totalSubmissions: number;
  totalCampaigns: number;
  activeCampaigns: number;
  pendingSubmissions: number;
  approvedSuggestions: number;
  rejectedSuggestions: number;
  totalVotes: number;
  approvalRate: number;
  rejectionRate: number;
  dailyParticipation: { date: string; submissions: number; votes: number }[];
  campaignBreakdown: {
    campaignId: string;
    title: string;
    submissions: number;
    votes: number;
  }[];
}

export interface TemplateDefinition {
  templateId: string;
  name: string;
  description: string;
  category: string;
  campaign: Omit<CampaignConfig, 'campaignId' | 'applicationId' | 'createdAt'>;
}

export interface TelegramUserContext {
  id: number;
  firstName: string;
  lastName?: string;
  username?: string;
  languageCode?: string;
  isPremium?: boolean;
}

export type FormValues = Record<string, string | number | boolean | string[]>;
