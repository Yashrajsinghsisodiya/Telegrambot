import React, { createContext, useContext, useMemo, useState } from 'react';
import {
  DEFAULT_APPLICATION_CONFIG,
  INITIAL_CAMPAIGNS,
  MOCK_ACTIVITY,
  MOCK_SUGGESTIONS,
} from '@/config/templates/loaderRequests';
import type {
  ActivityItem,
  ApplicationConfig,
  CampaignConfig,
  FormValues,
  SuggestionResult,
} from '@/types';

interface AppConfigContextValue {
  appConfig: ApplicationConfig;
  campaigns: CampaignConfig[];
  activeCampaign: CampaignConfig;
  setActiveCampaignId: (campaignId: string) => void;
  suggestions: SuggestionResult[];
  activity: ActivityItem[];
  totalSubmissionsCount: number;
  totalParticipantsCount: number;
  /** Phase 1 local preview submission handler (replaced by API service in Phase 2) */
  addPreviewSubmission: (campaignId: string, values: FormValues) => SuggestionResult;
}

const AppConfigContext = createContext<AppConfigContextValue | null>(null);

export const AppConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [appConfig] = useState<ApplicationConfig>(DEFAULT_APPLICATION_CONFIG);
  const [campaigns] = useState<CampaignConfig[]>(INITIAL_CAMPAIGNS);
  const [activeCampaignId, setActiveCampaignId] = useState<string>(
    INITIAL_CAMPAIGNS[0].campaignId
  );
  const [suggestions, setSuggestions] = useState<SuggestionResult[]>(MOCK_SUGGESTIONS);
  const [activity, setActivity] = useState<ActivityItem[]>(MOCK_ACTIVITY);

  const activeCampaign = useMemo(
    () =>
      campaigns.find((c) => c.campaignId === activeCampaignId) ?? campaigns[0],
    [campaigns, activeCampaignId]
  );

  const totalSubmissionsCount = useMemo(
    () => suggestions.reduce((sum, item) => sum + item.totalRequests, 0),
    [suggestions]
  );

  const totalParticipantsCount = useMemo(
    () => Math.max(1, Math.round(totalSubmissionsCount * 0.78)),
    [totalSubmissionsCount]
  );

  const addPreviewSubmission = (campaignId: string, values: FormValues): SuggestionResult => {
    const campaign = campaigns.find((c) => c.campaignId === campaignId) ?? activeCampaign;
    const primaryField =
      campaign.formSchema.find((f) => f.isPrimarySuggestionField) ?? campaign.formSchema[0];
    const categoryField = campaign.formSchema.find((f) => f.isCategoryField);

    const rawName = String(values[primaryField?.name ?? ''] ?? 'Untitled Request').trim();
    const category = categoryField ? String(values[categoryField.name] ?? '') || undefined : undefined;
    const normalized = rawName.toLowerCase();

    let updatedTarget: SuggestionResult | undefined;

    setSuggestions((prev) => {
      const existingIndex = prev.findIndex(
        (s) => s.campaignId === campaignId && s.suggestionName.toLowerCase() === normalized
      );

      let nextList: SuggestionResult[];
      if (existingIndex >= 0 && campaign.duplicateRule === 'merge') {
        nextList = prev.map((item, idx) => {
          if (idx !== existingIndex) return item;
          const updated: SuggestionResult = {
            ...item,
            totalRequests: item.totalRequests + 1,
            lastSubmittedAt: new Date().toISOString(),
          };
          updatedTarget = updated;
          return updated;
        });
      } else {
        const newSuggestion: SuggestionResult = {
          suggestionId: `sug_${Date.now()}`,
          campaignId,
          suggestionName: rawName,
          category,
          totalRequests: 1,
          totalVotes: 0,
          percentage: 0,
          rank: prev.length + 1,
          status: campaign.moderationMode === 'auto_approve' ? 'approved' : 'pending',
          createdAt: new Date().toISOString(),
          lastSubmittedAt: new Date().toISOString(),
        };
        updatedTarget = newSuggestion;
        nextList = [...prev, newSuggestion];
      }

      const grandTotal = nextList.reduce((acc, s) => acc + s.totalRequests, 0);
      return nextList
        .sort((a, b) => b.totalRequests - a.totalRequests)
        .map((item, index) => ({
          ...item,
          rank: index + 1,
          percentage:
            grandTotal > 0 ? Number(((item.totalRequests / grandTotal) * 100).toFixed(1)) : 0,
        }));
    });

    setActivity((prev) => [
      {
        id: `act_${Date.now()}`,
        type: 'submission',
        title: `Requested "${rawName}"`,
        actorLabel: 'You (Preview)',
        timestamp: 'Just now',
      },
      ...prev.slice(0, 7),
    ]);

    return (
      updatedTarget ?? {
        suggestionId: `sug_${Date.now()}`,
        campaignId,
        suggestionName: rawName,
        category,
        totalRequests: 1,
        totalVotes: 0,
        percentage: 0,
        rank: 1,
        status: 'approved',
        createdAt: new Date().toISOString(),
        lastSubmittedAt: new Date().toISOString(),
      }
    );
  };

  return (
    <AppConfigContext.Provider
      value={{
        appConfig,
        campaigns,
        activeCampaign,
        setActiveCampaignId,
        suggestions,
        activity,
        totalSubmissionsCount,
        totalParticipantsCount,
        addPreviewSubmission,
      }}
    >
      {children}
    </AppConfigContext.Provider>
  );
};

export function useAppConfig(): AppConfigContextValue {
  const ctx = useContext(AppConfigContext);
  if (!ctx) {
    throw new Error('useAppConfig must be used within an AppConfigProvider');
  }
  return ctx;
}
