import type { ApiConfig } from './apiConfig';
import { ProxyAdapter } from './ProxyAdapter';

/**
 * SupabaseAdapter uses the secure server proxy for authenticated writes
 * and admin operations (keeping service_role keys off the client), while
 * supporting Supabase Realtime polling/subscriptions when configured.
 */
export class SupabaseAdapter extends ProxyAdapter {
  override readonly name = 'supabase';

  constructor(config: ApiConfig) {
    super(config);
  }

  isRealtimeConfigured(): boolean {
    return Boolean(this.config.supabaseUrl && this.config.supabaseAnonKey);
  }
}
