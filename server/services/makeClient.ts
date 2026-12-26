import type { ServerConfig } from '../config';

export type MakeAction =
  | 'submit_suggestion'
  | 'fetch_public_results'
  | 'fetch_leaderboard'
  | 'fetch_campaign_config'
  | 'fetch_user_history'
  | 'submit_vote'
  | 'admin_approve'
  | 'admin_reject'
  | 'admin_edit_submission'
  | 'update_campaign_settings'
  | 'update_application_settings'
  | 'fetch_admin_dashboard'
  | 'fetch_users';

export interface MakeCallOptions {
  action: MakeAction;
  payload: Record<string, unknown>;
  idempotencyKey?: string;
  timeoutMs?: number;
  maxRetries?: number;
}

export interface MakeResponse<T = unknown> {
  forwarded: boolean;
  data?: T;
}

export class MakeIntegrationError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'MakeIntegrationError';
    this.statusCode = statusCode;
  }
}

export class MakeClient {
  private config: ServerConfig;

  constructor(config: ServerConfig) {
    this.config = config;
  }

  private resolveWebhookUrl(action: MakeAction): string {
    switch (action) {
      case 'submit_suggestion':
      case 'submit_vote':
        return this.config.makeSubmitWebhookUrl;
      case 'fetch_public_results':
      case 'fetch_leaderboard':
      case 'fetch_user_history':
        return this.config.makeResultsWebhookUrl;
      case 'fetch_campaign_config':
      case 'update_campaign_settings':
      case 'update_application_settings':
        return this.config.makeConfigWebhookUrl;
      case 'admin_approve':
      case 'admin_reject':
      case 'admin_edit_submission':
      case 'fetch_admin_dashboard':
      case 'fetch_users':
        return this.config.makeAdminWebhookUrl;
    }
  }

  isActionConfigured(action: MakeAction): boolean {
    return Boolean(this.resolveWebhookUrl(action));
  }

  async dispatch<T = unknown>(options: MakeCallOptions): Promise<MakeResponse<T>> {
    const url = this.resolveWebhookUrl(options.action);
    if (!url) {
      return { forwarded: false };
    }

    const timeoutMs = options.timeoutMs ?? 8000;
    const maxRetries = options.maxRetries ?? 1;
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (this.config.makeWebhookSecret) {
          headers['x-make-webhook-secret'] = this.config.makeWebhookSecret;
        }
        if (options.idempotencyKey) {
          headers['x-idempotency-key'] = options.idempotencyKey;
        }

        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: options.action,
            timestamp: new Date().toISOString(),
            ...options.payload,
          }),
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (!response.ok) {
          const text = await response.text().catch(() => '');
          if (response.status >= 500 && attempt < maxRetries) {
            lastError = new MakeIntegrationError(
              `Make.com webhook returned ${response.status}: ${text}`,
              502
            );
            continue;
          }
          throw new MakeIntegrationError(
            `Make.com webhook failed (${response.status}): ${text || response.statusText}`,
            502
          );
        }

        const contentType = response.headers.get('content-type') || '';
        const data = contentType.includes('application/json')
          ? ((await response.json()) as T)
          : undefined;

        return { forwarded: true, data };
      } catch (err) {
        lastError =
          err instanceof Error ? err : new Error('Unknown Make.com webhook error');
        if (attempt >= maxRetries) {
          break;
        }
      }
    }

    throw new MakeIntegrationError(
      lastError?.message || 'Make.com automation request failed',
      502
    );
  }
}
