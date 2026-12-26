/// <reference types="vite/client" />

interface TelegramWindow {
  WebApp?: {
    initData?: string;
    HapticFeedback?: unknown;
  };
}

declare global {
  interface Window {
    Telegram?: TelegramWindow;
  }
}

export {};
