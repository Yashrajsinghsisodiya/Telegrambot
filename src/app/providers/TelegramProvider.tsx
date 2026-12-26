import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import WebApp from '@twa-dev/sdk';
import {
  detectTelegramEnvironment,
  initTelegramWebApp,
  telegramBridge,
} from '@/services/telegram/telegramBridge';
import type { TelegramUserContext } from '@/types';

interface MainButtonConfig {
  text: string;
  visible: boolean;
  disabled?: boolean;
  loading?: boolean;
  onClick?: () => void;
}

interface TelegramContextValue {
  isTelegram: boolean;
  isPreviewMode: boolean;
  platform: string;
  colorScheme: 'light' | 'dark';
  initDataRaw: string;
  user: TelegramUserContext;
  mobileFramePreview: boolean;
  setMobileFramePreview: (enabled: boolean) => void;
  togglePreviewTheme: () => void;
  setBackButton: (visible: boolean, onClick?: () => void) => void;
  setMainButton: (config: MainButtonConfig) => void;
  backButtonState: { visible: boolean; onClick?: () => void };
  mainButtonState: MainButtonConfig;
}

const TelegramContext = createContext<TelegramContextValue | null>(null);

export const TelegramProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [env] = useState(() => detectTelegramEnvironment());
  const [colorScheme, setColorScheme] = useState<'light' | 'dark'>(env.colorScheme);
  const [mobileFramePreview, setMobileFramePreview] = useState<boolean>(!env.isTelegram);
  const [backButtonState, setBackButtonState] = useState<{
    visible: boolean;
    onClick?: () => void;
  }>({ visible: false });
  const [mainButtonState, setMainButtonState] = useState<MainButtonConfig>({
    text: 'Continue',
    visible: false,
  });

  useEffect(() => {
    initTelegramWebApp();

    if (env.isTelegram) {
      const handleThemeChange = () => {
        setColorScheme(WebApp.colorScheme === 'dark' ? 'dark' : 'light');
      };
      WebApp.onEvent('themeChanged', handleThemeChange);
      return () => {
        WebApp.offEvent('themeChanged', handleThemeChange);
      };
    }
  }, [env.isTelegram]);

  useEffect(() => {
    const root = document.documentElement;
    if (colorScheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [colorScheme]);

  const togglePreviewTheme = useCallback(() => {
    setColorScheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const setBackButton = useCallback(
    (visible: boolean, onClick?: () => void) => {
      setBackButtonState({ visible, onClick });
      if (!env.isTelegram) return;
      try {
        if (visible) {
          WebApp.BackButton.show();
          if (onClick) WebApp.BackButton.onClick(onClick);
        } else {
          WebApp.BackButton.hide();
        }
      } catch {
        // Ignore in preview
      }
    },
    [env.isTelegram]
  );

  const setMainButton = useCallback(
    (config: MainButtonConfig) => {
      setMainButtonState(config);
      if (!env.isTelegram) return;
      try {
        WebApp.MainButton.setText(config.text);
        if (config.loading) {
          WebApp.MainButton.showProgress();
        } else {
          WebApp.MainButton.hideProgress();
        }
        if (config.disabled) {
          WebApp.MainButton.disable();
        } else {
          WebApp.MainButton.enable();
        }
        if (config.visible) {
          WebApp.MainButton.show();
          if (config.onClick) WebApp.MainButton.onClick(config.onClick);
        } else {
          WebApp.MainButton.hide();
        }
      } catch {
        // Ignore in preview
      }
    },
    [env.isTelegram]
  );

  // Clean up Telegram event listeners when button handlers change
  useEffect(() => {
    if (!env.isTelegram || !backButtonState.onClick) return;
    const fn = backButtonState.onClick;
    return () => {
      try {
        WebApp.BackButton.offClick(fn);
      } catch {
        // Ignore
      }
    };
  }, [env.isTelegram, backButtonState]);

  useEffect(() => {
    if (!env.isTelegram || !mainButtonState.onClick) return;
    const fn = mainButtonState.onClick;
    return () => {
      try {
        WebApp.MainButton.offClick(fn);
      } catch {
        // Ignore
      }
    };
  }, [env.isTelegram, mainButtonState]);

  return (
    <TelegramContext.Provider
      value={{
        isTelegram: env.isTelegram,
        isPreviewMode: !env.isTelegram,
        platform: env.platform,
        colorScheme,
        initDataRaw: env.initDataRaw,
        user: env.user,
        mobileFramePreview,
        setMobileFramePreview,
        togglePreviewTheme,
        setBackButton,
        setMainButton,
        backButtonState,
        mainButtonState,
      }}
    >
      {children}
    </TelegramContext.Provider>
  );
};

export function useTelegram(): TelegramContextValue {
  const ctx = useContext(TelegramContext);
  if (!ctx) {
    throw new Error('useTelegram must be used within a TelegramProvider');
  }
  return ctx;
}

export { telegramBridge };
