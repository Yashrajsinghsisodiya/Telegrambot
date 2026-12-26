import type {
  ActivityItem,
  AdminRole,
  AnalyticsSummary,
  SubmissionRecord,
  SuggestionResult,
  TelegramUserContext,
} from '@/types';

export type BackendProviderType = 'proxy' | 'make' | 'supabase' | 'local';

export interface ApiResponseEnvelope<T> {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code: string;
    details?: unknown;
  };
}

export interface AuthSessionResponse {
  token: string;
  user: TelegramUserContext;
  isAdmin: boolean;
  adminRole: AdminRole | null;
  expiresInSeconds: number;
  isDevSession: boolean;
}

export interface LeaderboardQuery {
  campaignId: string;
  search?: string;
  category?: string;
  sort?: 'popular' | 'newest' | 'votes';
  page?: number;
  limit?: number;
}

export interface LeaderboardResponse {
  items: SuggestionResult[];
  totalItems: number;
  totalSubmissions: number;
  uniqueParticipants: number;
  page: number;
  totalPages: number;
  activity: ActivityItem[];
}

export interface SubmitSuggestionResponse {
  submission: SubmissionRecord;
  suggestion: SuggestionResult;
}

export interface AdminDashboardResponse {
  analytics: AnalyticsSummary;
  recentSubmissions: SubmissionRecord[];
}
