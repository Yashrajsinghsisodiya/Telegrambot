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
  /** Marks the primary field used for suggestion aggregation & duplicate matching */
  isPrimarySuggestionField?: boolean;
  /** Marks the category field for results filtering */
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
  primaryColor: string;
  secondaryColor: string;
  theme: ThemeMode;
  footerText: string;
}

export interface ApplicationConfig {
  applicationId: string;
  applicationName: string;
  description: string;
  welcomeMessage: string;
  defaultLanguage: string;
  activeTemplateId: string;
  branding: ApplicationBranding;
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
}

export interface ActivityItem {
  id: string;
  type: 'submission' | 'approval' | 'vote';
  title: string;
  actorLabel: string;
  timestamp: string;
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
