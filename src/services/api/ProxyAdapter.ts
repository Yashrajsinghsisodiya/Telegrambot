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
import type { ApiConfig } from './apiConfig';
import type {
  AdminDashboardResponse,
  ApiResponseEnvelope,
  AuthSessionResponse,
  LeaderboardQuery,
  LeaderboardResponse,
  SubmitSuggestionResponse,
} from './apiTypes';
import type { BackendAdapter } from './BackendAdapter';

export class ApiError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 500, code = 'API_ERROR') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export class ProxyAdapter implements BackendAdapter {
  readonly name: string = 'proxy';
  protected config: ApiConfig;
  protected token: string | null = null;

  constructor(config: ApiConfig) {
    this.config = config;
    try {
      this.token = sessionStorage.getItem('tma_session_token');
    } catch {
      this.token = null;
    }
  }

  setToken(token: string | null) {
    this.token = token;
    try {
      if (token) {
        sessionStorage.setItem('tma_session_token', token);
      } else {
        sessionStorage.removeItem('tma_session_token');
      }
    } catch {
      // Ignore storage errors
    }
  }

  protected async request<T>(
    path: string,
    options: RequestInit & { idempotencyKey?: string; retryable?: boolean } = {}
  ): Promise<T> {
    const maxAttempts = options.retryable ? this.config.maxRetries + 1 : 1;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          ...(options.headers as Record<string, string>),
        };
        if (this.token) {
          headers.Authorization = `Bearer ${this.token}`;
        }
        if (options.idempotencyKey) {
          headers['Idempotency-Key'] = options.idempotencyKey;
        }

        const res = await fetch(`${this.config.baseUrl}${path}`, {
          ...options,
          headers,
          signal: AbortSignal.timeout(this.config.timeoutMs),
        });

        const json = (await res.json()) as ApiResponseEnvelope<T>;
        if (!res.ok || !json.success) {
          const detailMsg =
            typeof json.error?.details === 'string'
              ? json.error.details
              : json.message || `Request failed (${res.status})`;

          if (res.status >= 500 && attempt + 1 < maxAttempts) {
            lastError = new ApiError(detailMsg, res.status, json.error?.code);
            continue;
          }
          throw new ApiError(detailMsg, res.status, json.error?.code || 'API_ERROR');
        }

        return json.data as T;
      } catch (err) {
        if (err instanceof ApiError && err.status < 500) {
          throw err;
        }
        lastError = err instanceof Error ? err : new Error('Network error');
        if (attempt + 1 >= maxAttempts) {
          break;
        }
      }
    }

    if (lastError instanceof ApiError) throw lastError;
    throw new ApiError(lastError?.message || 'Request failed', 502, 'NETWORK_ERROR');
  }

  async authenticateTelegram(params: {
    initData?: string;
    devUser?: TelegramUserContext;
  }): Promise<AuthSessionResponse> {
    const data = await this.request<AuthSessionResponse>('/auth/telegram', {
      method: 'POST',
      body: JSON.stringify(params),
    });
    this.setToken(data.token);
    return data;
  }

  async logout(): Promise<void> {
    try {
      await this.request('/auth/logout', { method: 'POST' });
    } finally {
      this.setToken(null);
    }
  }

  getAppConfig(): Promise<ApplicationConfig> {
    return this.request('/app/config', { retryable: true });
  }

  getTemplates(): Promise<TemplateDefinition[]> {
    return this.request('/templates', { retryable: true });
  }

  getCampaigns(): Promise<CampaignConfig[]> {
    return this.request('/campaigns', { retryable: true });
  }

  getCampaign(campaignId: string): Promise<CampaignConfig> {
    return this.request(`/campaigns/${encodeURIComponent(campaignId)}`, {
      retryable: true,
    });
  }

  submitSuggestion(
    campaignId: string,
    values: FormValues,
    idempotencyKey?: string
  ): Promise<SubmitSuggestionResponse> {
    return this.request('/submissions', {
      method: 'POST',
      body: JSON.stringify({ campaignId, values }),
      idempotencyKey: idempotencyKey || crypto.randomUUID(),
      retryable: true,
    });
  }

  getMySubmissions(campaignId?: string): Promise<SubmissionRecord[]> {
    const qs = campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : '';
    return this.request(`/submissions/me${qs}`, { retryable: true });
  }

  getLeaderboard(query: LeaderboardQuery): Promise<LeaderboardResponse> {
    const params = new URLSearchParams({ campaignId: query.campaignId });
    if (query.search) params.set('search', query.search);
    if (query.category) params.set('category', query.category);
    if (query.sort) params.set('sort', query.sort);
    if (query.page) params.set('page', String(query.page));
    if (query.limit) params.set('limit', String(query.limit));
    return this.request(`/leaderboard?${params.toString()}`, { retryable: true });
  }

  castVote(
    campaignId: string,
    suggestionId: string,
    idempotencyKey?: string
  ): Promise<{ totalVotes: number }> {
    return this.request('/votes', {
      method: 'POST',
      body: JSON.stringify({ campaignId, suggestionId }),
      idempotencyKey: idempotencyKey || crypto.randomUUID(),
    });
  }

  async removeVote(campaignId: string, suggestionId: string): Promise<void> {
    await this.request(
      `/votes/${encodeURIComponent(suggestionId)}?campaignId=${encodeURIComponent(campaignId)}`,
      { method: 'DELETE' }
    );
  }

  getAdminDashboard(campaignId?: string): Promise<AdminDashboardResponse> {
    const qs = campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : '';
    return this.request(`/admin/dashboard${qs}`, { retryable: true });
  }

  getAdminSubmissions(filters: {
    campaignId?: string;
    status?: string;
    search?: string;
  }): Promise<SubmissionRecord[]> {
    const params = new URLSearchParams();
    if (filters.campaignId) params.set('campaignId', filters.campaignId);
    if (filters.status) params.set('status', filters.status);
    if (filters.search) params.set('search', filters.search);
    return this.request(`/admin/submissions?${params.toString()}`, { retryable: true });
  }

  approveSubmission(submissionId: string): Promise<SubmissionRecord> {
    return this.request(`/admin/submissions/${encodeURIComponent(submissionId)}/approve`, {
      method: 'POST',
    });
  }

  rejectSubmission(submissionId: string): Promise<SubmissionRecord> {
    return this.request(`/admin/submissions/${encodeURIComponent(submissionId)}/reject`, {
      method: 'POST',
    });
  }

  editSubmission(
    submissionId: string,
    patch: {
      suggestionName?: string;
      category?: string | null;
      status?: 'pending' | 'approved' | 'rejected';
      isFeatured?: boolean;
    }
  ): Promise<SubmissionRecord> {
    return this.request(`/admin/submissions/${encodeURIComponent(submissionId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteSubmission(submissionId: string): Promise<void> {
    await this.request(`/admin/submissions/${encodeURIComponent(submissionId)}`, {
      method: 'DELETE',
    });
  }

  async mergeSuggestions(
    campaignId: string,
    sourceSuggestionIds: string[],
    targetSuggestionId: string
  ): Promise<void> {
    await this.request('/admin/suggestions/merge', {
      method: 'POST',
      body: JSON.stringify({ campaignId, sourceSuggestionIds, targetSuggestionId }),
    });
  }

  getAdminUsers(): Promise<UserRecord[]> {
    return this.request('/admin/users', { retryable: true });
  }

  updateAdminUser(
    telegramUserId: string,
    patch: { status?: 'active' | 'blocked'; customSubmissionLimit?: number | null }
  ): Promise<UserRecord> {
    return this.request(`/admin/users/${encodeURIComponent(telegramUserId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  getAdminCampaigns(): Promise<CampaignConfig[]> {
    return this.request('/admin/campaigns', { retryable: true });
  }

  createCampaign(
    input: Omit<CampaignConfig, 'campaignId' | 'applicationId' | 'createdAt'>
  ): Promise<CampaignConfig> {
    return this.request('/admin/campaigns', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  updateCampaign(
    campaignId: string,
    patch: Partial<CampaignConfig>
  ): Promise<CampaignConfig> {
    return this.request(`/admin/campaigns/${encodeURIComponent(campaignId)}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  async deleteCampaign(campaignId: string): Promise<void> {
    await this.request(`/admin/campaigns/${encodeURIComponent(campaignId)}`, {
      method: 'DELETE',
    });
  }

  updateAppSettings(patch: Partial<ApplicationConfig>): Promise<ApplicationConfig> {
    return this.request('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  getChannelConfig(): Promise<ChannelConfig> {
    return this.request('/admin/channel', { retryable: true });
  }

  updateChannelConfig(patch: Partial<ChannelConfig>): Promise<ChannelConfig> {
    return this.request('/admin/channel', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  publishToChannel(params: {
    campaignId: string;
    mode: 'announcement' | 'results';
    updatePrevious?: boolean;
  }): Promise<{ messageId: number; chatId: string }> {
    return this.request('/admin/channel/publish', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  getAnalytics(campaignId?: string): Promise<AnalyticsSummary> {
    const qs = campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : '';
    return this.request(`/admin/analytics${qs}`, { retryable: true });
  }

  getAuditLogs(): Promise<AuditLogEntry[]> {
    return this.request('/admin/audit-logs', { retryable: true });
  }

  exportCsvUrl(campaignId?: string): string {
    const qs = campaignId ? `?campaignId=${encodeURIComponent(campaignId)}` : '';
    return `${this.config.baseUrl}/admin/export/csv${qs}`;
  }
}
