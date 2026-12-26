import WebApp from '@twa-dev/sdk';
import type { TelegramUserContext } from '@/types';

export interface TelegramEnvironment {
  isTelegram: boolean;
  platform: string;
  colorScheme: 'light' | 'dark';
  initDataRaw: string;
  user: TelegramUserContext;
}

const PREVIEW_MOCK_USER: TelegramUserContext = {
  id: 100000001,
  firstName: 'Alex',
  lastName: 'Preview',
  username: 'alex_preview',
  languageCode: 'en',
  isPremium: true,
};

export function detectTelegramEnvironment(): TelegramEnvironment {
  const hasTelegramRuntime =
    typeof window !== 'undefined' &&
    Boolean(window.Telegram?.WebApp) &&
    Boolean(WebApp.initData && WebApp.initData.length > 0);

  if (hasTelegramRuntime) {
    const tgUser = WebApp.initDataUnsafe?.user;
    return {
      isTelegram: true,
      platform: WebApp.platform || 'unknown',
      colorScheme: WebApp.colorScheme === 'dark' ? 'dark' : 'light',
      initDataRaw: WebApp.initData,
      user: tgUser
        ? {
            id: tgUser.id,
            firstName: tgUser.first_name,
            lastName: tgUser.last_name,
            username: tgUser.username,
            languageCode: tgUser.language_code,
            isPremium: tgUser.is_premium,
          }
        : PREVIEW_MOCK_USER,
    };
  }

  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-color-scheme: dark)').matches;

  return {
    isTelegram: false,
    platform: 'browser-preview',
    colorScheme: prefersDark ? 'dark' : 'light',
    initDataRaw: '',
    user: PREVIEW_MOCK_USER,
  };
}

export function initTelegramWebApp(): void {
  try {
    if (typeof window !== 'undefined' && window.Telegram?.WebApp) {
      WebApp.ready();
      WebApp.expand();
    }
  } catch {
    // Safe fallback in non-Telegram browser preview
  }
}

export function hapticFeedback(type: 'light' | 'medium' | 'success' | 'error'): void {
  try {
    if (!window.Telegram?.WebApp?.HapticFeedback) return;
    if (type === 'success' || type === 'error') {
      WebApp.HapticFeedback.notificationOccurred(type);
    } else {
      WebApp.HapticFeedback.impactOccurred(type);
    }
  } catch {
    // Ignore outside Telegram
  }
}

export const telegramBridge = {
  WebApp,
  detectTelegramEnvironment,
  initTelegramWebApp,
  hapticFeedback,
};
