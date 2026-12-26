import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Flame,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Sparkles,
  ThumbsUp,
  Trophy,
} from 'lucide-react';
import { useAppConfig } from '@/app/providers/AppConfigProvider';
import { useTelegram, telegramBridge } from '@/app/providers/TelegramProvider';
import { EmptyState } from '@/components/common/EmptyState';
import { SkeletonCard } from '@/components/common/LoadingSkeleton';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { SuggestionResult } from '@/types';

interface LeaderboardViewProps {
  onBack: () => void;
  onNavigateForm: () => void;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  onBack,
  onNavigateForm,
}) => {
  const {
    suggestions,
    activeCampaign,
    appConfig,
    totalItems,
    totalPages,
    isLoading,
    error,
    refreshLeaderboard,
    toggleVote,
  } = useAppConfig();
  const { setBackButton, isTelegram } = useTelegram();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'votes'>(
    appConfig.resultsSettings.defaultSort
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [page, setPage] = useState(1);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    setBackButton(true, onBack);
    return () => setBackButton(false);
  }, [setBackButton, onBack]);

  useEffect(() => {
    void refreshLeaderboard({
      search: searchQuery || undefined,
      category: selectedCategory,
      sort: sortBy,
      page,
      limit: 10,
    });
  }, [searchQuery, selectedCategory, sortBy, page, refreshLeaderboard]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    const catField = activeCampaign.formSchema.find((f) => f.isCategoryField);
    for (const opt of catField?.options ?? []) {
      set.add(opt.value);
    }
    for (const s of suggestions) {
      if (s.category) set.add(s.category);
    }
    return Array.from(set);
  }, [activeCampaign.formSchema, suggestions]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await refreshLeaderboard({
      search: searchQuery || undefined,
      category: selectedCategory,
      sort: sortBy,
      page,
      limit: 10,
    });
    setIsRefreshing(false);
  };

  const handleVote = async (item: SuggestionResult) => {
    setVotingId(item.suggestionId);
    setVoteError(null);
    try {
      await toggleVote(activeCampaign.campaignId, item);
      telegramBridge.hapticFeedback('light');
    } catch (err) {
      telegramBridge.hapticFeedback('error');
      setVoteError(err instanceof Error ? err.message : 'Unable to record vote');
    } finally {
      setVotingId(null);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      {!isTelegram && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="-ml-2 gap-1.5 text-muted-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Button>
      )}

      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Trophy className="h-5 w-5 text-amber-500" />
            Community Results
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {activeCampaign.title} · Auto-refresh every{' '}
            {appConfig.resultsSettings.refreshIntervalSeconds}s
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9"
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            title="Refresh results"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </Button>
          <Button size="sm" onClick={onNavigateForm} className="shrink-0 gap-1.5">
            <MessageSquarePlus className="h-3.5 w-3.5" />
            Request
          </Button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search suggestions..."
            value={searchQuery}
            onChange={(e) => {
              setPage(1);
              setSearchQuery(e.target.value);
            }}
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Select
            value={sortBy}
            onValueChange={(v) => {
              setPage(1);
              setSortBy(v as 'popular' | 'newest' | 'votes');
            }}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="popular">Most Requested</SelectItem>
              <SelectItem value="votes">Most Voted</SelectItem>
              <SelectItem value="newest">Newest First</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={selectedCategory}
            onValueChange={(v) => {
              setPage(1);
              setSelectedCategory(v);
            }}
          >
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="All Categories" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {categories.map((cat) => (
                <SelectItem key={cat} value={cat}>
                  {cat}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {voteError && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
          {voteError}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive flex items-center justify-between gap-2">
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={handleManualRefresh}>
            Retry
          </Button>
        </div>
      )}

      {/* Leaderboard List */}
      {isLoading && suggestions.length === 0 ? (
        <div className="space-y-3">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : suggestions.length === 0 && !searchQuery && selectedCategory === 'all' ? (
        <EmptyState
          icon={Trophy}
          title={appConfig.interfaceConfig?.emptyLeaderboardTitle || 'No suggestions yet'}
          description={
            appConfig.interfaceConfig?.emptyLeaderboardDescription ||
            'Be the first to submit a request for this campaign.'
          }
          actionLabel="Submit First Request"
          onAction={onNavigateForm}
        />
      ) : suggestions.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching suggestions"
          description="Try clearing your search or category filter, or submit a new suggestion."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearchQuery('');
            setSelectedCategory('all');
            setPage(1);
          }}
        />
      ) : (
        <div className="space-y-3">
          {suggestions.map((item) => {
            const isTop3 = item.rank <= 3;
            return (
              <Card
                key={item.suggestionId}
                className={
                  item.isFeatured ? 'border-primary/40 bg-primary/[0.03]' : undefined
                }
              >
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                          item.rank === 1
                            ? 'bg-amber-500/20 text-amber-600 dark:text-amber-400'
                            : item.rank === 2
                              ? 'bg-slate-400/20 text-slate-600 dark:text-slate-300'
                              : item.rank === 3
                                ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400'
                                : 'bg-secondary text-secondary-foreground'
                        }`}
                      >
                        #{item.rank}
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="font-semibold text-sm leading-snug truncate">
                            {item.suggestionName}
                          </h3>
                          {item.isFeatured && (
                            <Badge variant="default" className="h-5 gap-1 px-1.5 text-[10px]">
                              <Sparkles className="h-2.5 w-2.5" />
                              Featured
                            </Badge>
                          )}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                          {item.category && (
                            <Badge variant="secondary" className="text-[11px] font-normal">
                              {item.category}
                            </Badge>
                          )}
                          {appConfig.resultsSettings.showDates && (
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {formatShortDate(item.createdAt)}
                            </span>
                          )}
                          {item.submittedBy && (
                            <span className="text-[11px]">by {item.submittedBy}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      {appConfig.resultsSettings.showApprovalStatus && (
                        <StatusBadge status={item.status} />
                      )}
                      {isTop3 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                          <Flame className="h-3 w-3" />
                          Top {item.rank}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Progress, Request Count & Voting */}
                  <div className="mt-3.5 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {item.totalRequests}{' '}
                        {item.totalRequests === 1 ? 'request' : 'requests'}
                      </span>
                      {appConfig.resultsSettings.showPercentages && (
                        <span className="text-muted-foreground font-medium">
                          {item.percentage}%
                        </span>
                      )}
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-primary transition-all duration-500"
                        style={{
                          width: `${Math.min(100, Math.max(3, item.percentage))}%`,
                        }}
                      />
                    </div>

                    {activeCampaign.votingConfig.enabled && (
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-xs text-muted-foreground">
                          {activeCampaign.votingConfig.publicResults
                            ? `${item.totalVotes} ${item.totalVotes === 1 ? 'vote' : 'votes'}`
                            : 'Votes hidden'}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant={item.userHasVoted ? 'default' : 'outline'}
                          className="h-8 gap-1.5 text-xs"
                          disabled={votingId === item.suggestionId}
                          onClick={() => handleVote(item)}
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          {item.userHasVoted ? 'Voted' : 'Vote'}
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
                Page {page} of {totalPages} ({totalItems} total)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
