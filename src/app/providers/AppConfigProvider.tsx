import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_APPLICATION_CONFIG,
  INITIAL_CAMPAIGNS,
} from '@/config/templates/loaderRequests';
import { apiClient, ApiError } from '@/services/api/ApiClient';
import type { LeaderboardQuery } from '@/services/api/apiTypes';
import { useTelegram } from '@/app/providers/TelegramProvider';
import type {
  ActivityItem,
  AdminRole,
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
  totalItems: number;
  totalPages: number;
  isLoading: boolean;
  error: string | null;
  isAdmin: boolean;
  adminRole: AdminRole | null;
  isAuthenticated: boolean;
  refreshLeaderboard: (overrideQuery?: Partial<LeaderboardQuery>) => Promise<void>;
  refreshAll: () => Promise<void>;
  submitSuggestion: (campaignId: string, values: FormValues) => Promise<SuggestionResult>;
  toggleVote: (campaignId: string, suggestion: SuggestionResult) => Promise<void>;
}

const AppConfigContext = createContext<AppConfigContextValue | null>(null);

export const AppConfigProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isTelegram, initDataRaw, user } = useTelegram();

  const [appConfig, setAppConfig] = useState<ApplicationConfig>(DEFAULT_APPLICATION_CONFIG);
  const [campaigns, setCampaigns] = useState<CampaignConfig[]>(INITIAL_CAMPAIGNS);
  const [activeCampaignId, setActiveCampaignId] = useState<string>(
    INITIAL_CAMPAIGNS[0].campaignId
  );

  const [suggestions, setSuggestions] = useState<SuggestionResult[]>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const [totalSubmissionsCount, setTotalSubmissionsCount] = useState(0);
  const [totalParticipantsCount, setTotalParticipantsCount] = useState(0);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminRole, setAdminRole] = useState<AdminRole | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  const activeCampaign = useMemo(
    () => campaigns.find((c) => c.campaignId === activeCampaignId) ?? campaigns[0],
    [campaigns, activeCampaignId]
  );

  const authenticate = useCallback(async () => {
    try {
      const session = await apiClient.authenticateTelegram(
        isTelegram ? { initData: initDataRaw } : { devUser: user }
      );
      setIsAuthenticated(true);
      setIsAdmin(session.isAdmin);
      setAdminRole(session.adminRole);
    } catch {
      setIsAuthenticated(false);
      setIsAdmin(false);
      setAdminRole(null);
    }
  }, [isTelegram, initDataRaw, user]);

  const refreshLeaderboard = useCallback(
    async (overrideQuery?: Partial<LeaderboardQuery>) => {
      if (!activeCampaign) return;
      try {
        const res = await apiClient.getLeaderboard({
          campaignId: activeCampaign.campaignId,
          ...overrideQuery,
        });
        setSuggestions(res.items);
        setActivity(res.activity);
        setTotalSubmissionsCount(res.totalSubmissions);
        setTotalParticipantsCount(res.uniqueParticipants);
        setTotalItems(res.totalItems);
        setTotalPages(res.totalPages);
        setError(null);
      } catch (err) {
        setError(
          err instanceof ApiError ? err.message : 'Unable to load community results'
        );
      }
    },
    [activeCampaign]
  );

  const refreshAll = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      await authenticate();
      const [cfg, cmps] = await Promise.all([
        apiClient.getAppConfig(),
        apiClient.getCampaigns(),
      ]);
      setAppConfig(cfg);
      if (cmps.length > 0) {
        setCampaigns(cmps);
        if (!cmps.some((c) => c.campaignId === activeCampaignId)) {
          setActiveCampaignId(cmps[0].campaignId);
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Failed to connect to backend API'
      );
    } finally {
      setIsLoading(false);
    }
  }, [authenticate, activeCampaignId]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    void refreshLeaderboard();
  }, [refreshLeaderboard]);

  // Configurable periodic polling for live results
  useEffect(() => {
    const intervalSec = appConfig.resultsSettings.refreshIntervalSeconds;
    if (!intervalSec || intervalSec <= 0) return;
    const timer = setInterval(() => {
      void refreshLeaderboard();
    }, intervalSec * 1000);
    return () => clearInterval(timer);
  }, [appConfig.resultsSettings.refreshIntervalSeconds, refreshLeaderboard]);

  const submitSuggestion = useCallback(
    async (campaignId: string, values: FormValues): Promise<SuggestionResult> => {
      if (!isAuthenticated) {
        await authenticate();
      }
      const res = await apiClient.submitSuggestion(campaignId, values);
      await refreshLeaderboard();
      return res.suggestion;
    },
    [isAuthenticated, authenticate, refreshLeaderboard]
  );

  const toggleVote = useCallback(
    async (campaignId: string, suggestion: SuggestionResult) => {
      if (!isAuthenticated) {
        await authenticate();
      }
      if (suggestion.userHasVoted) {
        await apiClient.removeVote(campaignId, suggestion.suggestionId);
      } else {
        await apiClient.castVote(campaignId, suggestion.suggestionId);
      }
      await refreshLeaderboard();
    },
    [isAuthenticated, authenticate, refreshLeaderboard]
  );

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
        totalItems,
        totalPages,
        isLoading,
        error,
        isAdmin,
        adminRole,
        isAuthenticated,
        refreshLeaderboard,
        refreshAll,
        submitSuggestion,
        toggleVote,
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
