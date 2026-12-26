import React from 'react';
import { Monitor, Moon, Smartphone, Sun, Terminal } from 'lucide-react';
import { useTelegram } from '@/app/providers/TelegramProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export const PreviewToolbar: React.FC = () => {
  const {
    isPreviewMode,
    colorScheme,
    togglePreviewTheme,
    mobileFramePreview,
    setMobileFramePreview,
    user,
  } = useTelegram();

  if (!isPreviewMode) return null;

  return (
    <div className="sticky top-0 z-40 border-b bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="gap-1 font-medium">
            <Terminal className="h-3 w-3 text-primary" />
            Browser Preview
          </Badge>
          <span className="hidden text-muted-foreground sm:inline">
            Simulated user: <strong className="text-foreground">@{user.username}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setMobileFramePreview(!mobileFramePreview)}
            className="h-8 gap-1.5 px-2.5 text-xs"
            title="Toggle mobile frame preview"
          >
            {mobileFramePreview ? (
              <>
                <Monitor className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Full Width</span>
              </>
            ) : (
              <>
                <Smartphone className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Mobile Frame</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={togglePreviewTheme}
            className="h-8 gap-1.5 px-2.5 text-xs"
            title="Toggle Telegram light/dark theme"
          >
            {colorScheme === 'dark' ? (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="h-3.5 w-3.5 text-slate-600" />
                <span>Dark</span>
              </>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
};
