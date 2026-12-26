import crypto from 'crypto';
import type { TelegramUserContext } from '../src/types';

export interface VerifiedInitData {
  user: TelegramUserContext;
  authDate: number;
  queryId?: string;
}

export interface SessionPayload {
  jti: string;
  userId: string;
  username?: string;
  firstName: string;
  lastName?: string;
  isDevSession: boolean;
  iat: number;
  exp: number;
}

const revokedTokens = new Set<string>();

/**
 * Verifies Telegram Mini App initData per official Telegram documentation:
 * https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export function verifyTelegramInitData(
  initDataRaw: string,
  botToken: string,
  maxAgeSeconds = 86400,
  nowSeconds = Math.floor(Date.now() / 1000)
): VerifiedInitData {
  if (!initDataRaw || !initDataRaw.trim()) {
    throw new Error('Missing Telegram initData');
  }
  if (!botToken) {
    throw new Error('TELEGRAM_BOT_TOKEN is not configured on the server');
  }

  const params = new URLSearchParams(initDataRaw);
  const hash = params.get('hash');
  if (!hash) {
    throw new Error('Missing Telegram signature hash');
  }

  const authDateRaw = params.get('auth_date');
  const authDate = Number(authDateRaw);
  if (!authDateRaw || Number.isNaN(authDate)) {
    throw new Error('Invalid auth_date in initData');
  }

  if (nowSeconds - authDate > maxAgeSeconds) {
    throw new Error('Telegram authentication data has expired');
  }
  if (authDate - nowSeconds > 300) {
    throw new Error('Telegram auth_date is in the future');
  }

  const entries: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') {
      entries.push(`${key}=${value}`);
    }
  });
  entries.sort();
  const dataCheckString = entries.join('\n');

  const secretKey = crypto
    .createHmac('sha256', 'WebAppData')
    .update(botToken)
    .digest();

  const computedHash = crypto
    .createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const hashBuf = Buffer.from(hash, 'hex');
  const computedBuf = Buffer.from(computedHash, 'hex');

  if (
    hashBuf.length !== computedBuf.length ||
    !crypto.timingSafeEqual(hashBuf, computedBuf)
  ) {
    throw new Error('Invalid Telegram authentication signature');
  }

  const userJson = params.get('user');
  if (!userJson) {
    throw new Error('Missing user payload in initData');
  }

  const parsed = JSON.parse(userJson) as {
    id: number;
    first_name: string;
    last_name?: string;
    username?: string;
    language_code?: string;
    is_premium?: boolean;
  };

  if (!parsed?.id || !parsed?.first_name) {
    throw new Error('Incomplete user data in initData');
  }

  return {
    user: {
      id: parsed.id,
      firstName: parsed.first_name,
      lastName: parsed.last_name,
      username: parsed.username,
      languageCode: parsed.language_code,
      isPremium: parsed.is_premium,
    },
    authDate,
    queryId: params.get('query_id') || undefined,
  };
}

export function createSessionToken(
  user: TelegramUserContext,
  secret: string,
  ttlSeconds: number,
  isDevSession = false
): string {
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured');
  }
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    jti: crypto.randomUUID(),
    userId: String(user.id),
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    isDevSession,
    iat: now,
    exp: now + ttlSeconds,
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  return `${encoded}.${signature}`;
}

export function verifySessionToken(
  token: string,
  secret: string,
  nowSeconds = Math.floor(Date.now() / 1000)
): SessionPayload {
  if (!secret) {
    throw new Error('SESSION_SECRET is not configured');
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    throw new Error('Malformed session token');
  }
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    throw new Error('Invalid session signature');
  }

  const payload = JSON.parse(
    Buffer.from(encoded, 'base64url').toString('utf8')
  ) as SessionPayload;

  if (revokedTokens.has(payload.jti)) {
    throw new Error('Session has been logged out');
  }

  if (payload.exp <= nowSeconds) {
    throw new Error('Session expired');
  }

  return payload;
}

export function revokeSessionToken(jti: string): void {
  revokedTokens.add(jti);
}
