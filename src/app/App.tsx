import React, { useState } from 'react';
import { BarChart3, Home, MessageSquarePlus, Shield } from 'lucide-react';
import { AppConfigProvider, useAppConfig } from '@/app/providers/AppConfigProvider';
import { TelegramProvider, useTelegram } from '@/app/providers/TelegramProvider';
import { PreviewToolbar } from '@/components/common/PreviewToolbar';
import { AdminDashboard } from '@/features/admin/AdminDashboard';
import { DynamicFormRenderer } from '@/features/public/DynamicFormRenderer';
import { HomeScreen } from '@/features/public/HomeScreen';
import { SubmissionSuccess } from '@/features/public/SubmissionSuccess';
import { LeaderboardView } from '@/features/results/LeaderboardView';
import type { FormValues, SuggestionResult } from '@/types';

type ActiveRoute = 'home' | 'submit' | 'success' | 'results' | 'admin';

const MainShell: React.FC = () => {
  const { mobileFramePreview, isPreviewMode } = useTelegram();
  const { activeCampaign, submitSuggestion, isAdmin } = useAppConfig();

  const [route, setRoute] = useState<ActiveRoute>('home');
  const [lastSubmitted, setLastSubmitted] = useState<SuggestionResult | null>(null);

  const handleFormSubmit = async (values: FormValues) => {
    const result = await submitSuggestion(activeCampaign.campaignId, values);
    setLastSubmitted(result);
    setRoute('success');
  };

  const containerClass =
    isPreviewMode && mobileFramePreview
      ? 'mx-auto my-4 w-full max-w-[430px] min-h-[calc(100vh-5rem)] rounded-3xl border bg-background shadow-xl overflow-hidden flex flex-col'
      : 'mx-auto w-full max-w-3xl min-h-screen flex flex-col';

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <PreviewToolbar />

      <div className={containerClass}>
        <main className="flex-1 px-4 pt-4 pb-20">
          {route === 'home' && (
            <HomeScreen
              onNavigateForm={() => setRoute('submit')}
              onNavigateResults={() => setRoute('results')}
            />
          )}

          {route === 'submit' && (
            <DynamicFormRenderer
              campaign={activeCampaign}
              onBack={() => setRoute('home')}
              onSubmit={handleFormSubmit}
            />
          )}

          {route === 'success' && lastSubmitted && (
            <SubmissionSuccess
              suggestion={lastSubmitted}
              onViewResults={() => setRoute('results')}
              onSubmitAnother={() => setRoute('submit')}
            />
          )}

          {route === 'results' && (
            <LeaderboardView
              onBack={() => setRoute('home')}
              onNavigateForm={() => setRoute('submit')}
            />
          )}

          {route === 'admin' && isAdmin && <AdminDashboard />}
        </main>

        {/* Bottom Mobile Navigation */}
        <nav className="sticky bottom-0 z-30 border-t bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85">
          <div className={`grid ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'} px-2 py-1.5`}>
            <button
              type="button"
              onClick={() => setRoute('home')}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                route === 'home'
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Home className="h-4 w-4" />
              Home
            </button>

            <button
              type="button"
              onClick={() => setRoute('submit')}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                route === 'submit' || route === 'success'
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <MessageSquarePlus className="h-4 w-4" />
              Request
            </button>

            <button
              type="button"
              onClick={() => setRoute('results')}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                route === 'results'
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              Results
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setRoute('admin')}
                className={`flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[11px] font-medium transition-colors ${
                  route === 'admin'
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <Shield className="h-4 w-4" />
                Admin
              </button>
            )}
          </div>
        </nav>
      </div>
    </div>
  );
};

export function App() {
  return (
    <TelegramProvider>
      <AppConfigProvider>
        <MainShell />
      </AppConfigProvider>
    </TelegramProvider>
  );
}

export default App;
