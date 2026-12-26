import { getApiConfig } from './apiConfig';
import type { BackendAdapter } from './BackendAdapter';
import { LocalAdapter } from './LocalAdapter';
import { MakeAdapter } from './MakeAdapter';
import { ProxyAdapter } from './ProxyAdapter';
import { SupabaseAdapter } from './SupabaseAdapter';

function createAdapter(): BackendAdapter {
  const config = getApiConfig();
  switch (config.provider) {
    case 'make':
      return new MakeAdapter(config);
    case 'supabase':
      return new SupabaseAdapter(config);
    case 'local':
      return new LocalAdapter();
    case 'proxy':
    default:
      return new ProxyAdapter(config);
  }
}

export const apiClient: BackendAdapter = createAdapter();
export { ApiError } from './ProxyAdapter';
