import type { ApiConfig } from './apiConfig';
import { ProxyAdapter } from './ProxyAdapter';

/**
 * MakeAdapter routes all Make.com webhook actions through the secure
 * server-side proxy (/api/*) so Make webhook URLs and secrets are never
 * exposed to the frontend bundle.
 */
export class MakeAdapter extends ProxyAdapter {
  override readonly name = 'make';

  constructor(config: ApiConfig) {
    super(config);
  }
}
