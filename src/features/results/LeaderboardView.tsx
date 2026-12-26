import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Flame,
  MessageSquarePlus,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useAppConfig } from '@/app/providers/AppConfigProvider';
import { useTelegram } from '@/app/providers/TelegramProvider';
import { EmptyState } from '@/components/common/EmptyState';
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
  const { suggestions, activeCampaign, appConfig } = useAppConfig();
  const { setBackButton, isTelegram } = useTelegram();

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'popular' | 'newest'>(
    appConfig.resultsSettings.defaultSort
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  useEffect(() => {
    setBackButton(true, onBack);
    return () => setBackButton(false);
  }, [setBackButton, onBack]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const s of suggestions) {
      if (s.category) set.add(s.category);
    }
    return Array.from(set);
  }, [suggestions]);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return suggestions
      .filter((item) => item.campaignId === activeCampaign.campaignId)
      .filter((item) => {
        if (activeCampaign.visibility === 'approved_only') {
          return item.status === 'approved';
        }
        return item.status !== 'rejected';
      })
      .filter((item) => {
        if (selectedCategory !== 'all' && item.category !== selectedCategory) {
          return false;
        }
        if (q && !item.suggestionName.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'newest') {
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        }
        return b.totalRequests - a.totalRequests;
      });
  }, [suggestions, activeCampaign, searchQuery, selectedCategory, sortBy]);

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
            Live leaderboard for {activeCampaign.title}
          </p>
        </div>
        <Button size="sm" onClick={onNavigateForm} className="shrink-0 gap-1.5">
          <MessageSquarePlus className="h-3.5 w-3.5" />
          Request
        </Button>
      </div>

      {/* Search & Filters */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search suggestions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Select value={sortBy} onValueChange={(v) => setSortBy(v as 'popular' | 'newest')}>
            <SelectTrigger className="h-9 text-xs">
              <SelectValue placeholder="Sort by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="popular">Most Popular</SelectItem>
              <SelectItem value="newest">Newest First</SelectItem>
            </SelectContent>
          </Select>

          <Select value={selectedCategory} onValueChange={setSelectedCategory}>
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

      {/* Leaderboard List */}
      {suggestions.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No suggestions yet"
          description="Be the first to submit a request for this campaign."
          actionLabel="Submit First Request"
          onAction={onNavigateForm}
        />
      ) : filteredResults.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching suggestions"
          description="Try clearing your search or category filter, or submit a new suggestion."
          actionLabel="Reset Filters"
          onAction={() => {
            setSearchQuery('');
            setSelectedCategory('all');
          }}
        />
      ) : (
        <div className="space-y-3">
          {filteredResults.map((item) => {
            const isTop3 = item.rank <= 3;
            return (
              <Card
                key={item.suggestionId}
                className={
                  item.isFeatured
                    ? 'border-primary/40 bg-primary/[0.03]'
                    : undefined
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

                  {/* Progress & Request Count */}
                  <div className="mt-3.5 space-y-1.5">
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
                        style={{ width: `${Math.min(100, Math.max(3, item.percentage))}%` }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
};
