import path from 'path';

export interface ServerConfig {
  nodeEnv: string;
  port: number;
  botToken: string;
  sessionSecret: string;
  sessionTtlSeconds: number;
  initDataMaxAgeSeconds: number;
  devAuthEnabled: boolean;
  adminTelegramIds: string[];
  dataFilePath: string;
  makeSubmitWebhookUrl: string;
  makeResultsWebhookUrl: string;
  makeConfigWebhookUrl: string;
  makeAdminWebhookUrl: string;
  makeWebhookSecret: string;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
}

export function loadServerConfig(): ServerConfig {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const isProd = nodeEnv === 'production';

  return {
    nodeEnv,
    port: Number(process.env.PORT || 3001),
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    sessionSecret:
      process.env.SESSION_SECRET ||
      (isProd ? '' : 'dev-only-insecure-session-secret-change-in-prod'),
    sessionTtlSeconds: Number(process.env.SESSION_TTL_SECONDS || 3600),
    initDataMaxAgeSeconds: Number(process.env.TELEGRAM_INIT_DATA_MAX_AGE || 86400),
    // Development auth is NEVER enabled in production
    devAuthEnabled: !isProd && process.env.DEV_AUTH_ENABLED !== 'false',
    adminTelegramIds: (process.env.ADMIN_TELEGRAM_IDS || '100000001')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    dataFilePath:
      process.env.DATA_FILE_PATH ||
      path.resolve(process.cwd(), 'data', 'datastore.json'),
    makeSubmitWebhookUrl: process.env.MAKE_SUBMIT_WEBHOOK_URL || '',
    makeResultsWebhookUrl: process.env.MAKE_RESULTS_WEBHOOK_URL || '',
    makeConfigWebhookUrl: process.env.MAKE_CONFIG_WEBHOOK_URL || '',
    makeAdminWebhookUrl: process.env.MAKE_ADMIN_WEBHOOK_URL || '',
    makeWebhookSecret: process.env.MAKE_WEBHOOK_SECRET || '',
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}
