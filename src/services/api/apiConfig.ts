import type { BackendProviderType } from './apiTypes';

export interface ApiConfig {
  provider: BackendProviderType;
  baseUrl: string;
  timeoutMs: number;
  maxRetries: number;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
}

export function getApiConfig(): ApiConfig {
  const provider =
    (import.meta.env.VITE_BACKEND_PROVIDER as BackendProviderType | undefined) ||
    'proxy';

  return {
    provider,
    baseUrl: import.meta.env.VITE_API_BASE_URL || '/api',
    timeoutMs: Number(import.meta.env.VITE_API_TIMEOUT_MS || 10000),
    maxRetries: Number(import.meta.env.VITE_API_MAX_RETRIES || 1),
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
    supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  };
}
