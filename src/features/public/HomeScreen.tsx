import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Clock,
  MessageSquarePlus,
  Sparkles,
  ThumbsUp,
  Users,
} from 'lucide-react';
import { useAppConfig } from '@/app/providers/AppConfigProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

interface HomeScreenProps {
  onNavigateForm: () => void;
  onNavigateResults: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  onNavigateForm,
  onNavigateResults,
}) => {
  const {
    appConfig,
    campaigns,
    activeCampaign,
    setActiveCampaignId,
    activity,
    totalSubmissionsCount,
    totalParticipantsCount,
  } = useAppConfig();

  return (
    <div className="space-y-5 pb-6">
      {/* Branding Hero */}
      <div className="flex items-start gap-3.5 pt-1">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-base font-bold text-white shadow-sm"
          style={{
            background: `linear-gradient(135deg, ${appConfig.branding.primaryColor}, ${appConfig.branding.secondaryColor})`,
          }}
        >
          {appConfig.branding.logoText}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold tracking-tight">{appConfig.applicationName}</h1>
          <p className="mt-1 text-sm text-muted-foreground leading-relaxed">
            {appConfig.description}
          </p>
        </div>
      </div>

      {/* Welcome Banner */}
      <div className="rounded-2xl border bg-primary/5 px-4 py-3 text-sm text-foreground/90">
        <div className="flex items-start gap-2.5">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p className="leading-relaxed">{appConfig.welcomeMessage}</p>
        </div>
      </div>

      {/* Multi-Campaign Switcher */}
      {campaigns.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {campaigns.map((cmp) => {
            const active = cmp.campaignId === activeCampaign.campaignId;
            return (
              <button
                key={cmp.campaignId}
                type="button"
                onClick={() => setActiveCampaignId(cmp.campaignId)}
                className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-card text-muted-foreground hover:text-foreground'
                }`}
              >
                {cmp.badgeText || cmp.title}
              </button>
            );
          })}
        </div>
      )}

      {/* Active Campaign Card */}
      <Card className="overflow-hidden border-primary/20">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="default" className="rounded-full">
              {activeCampaign.badgeText || 'Active Campaign'}
            </Badge>
            <span className="text-xs font-medium text-muted-foreground capitalize">
              {activeCampaign.status}
            </span>
          </div>
          <CardTitle className="pt-2 text-lg">{activeCampaign.title}</CardTitle>
          <CardDescription>{activeCampaign.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-2.5 pt-1">
          <Button size="lg" className="w-full justify-between" onClick={onNavigateForm}>
            <span className="flex items-center gap-2">
              <MessageSquarePlus className="h-4 w-4" />
              Submit Suggestion
            </span>
            <ArrowRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="w-full justify-between"
            onClick={onNavigateResults}
          >
            <span className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              View Community Results
            </span>
            <ArrowRight className="h-4 w-4 text-muted-foreground" />
          </Button>
        </CardContent>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <MessageSquarePlus className="h-3.5 w-3.5 text-primary" />
              Total Submissions
            </div>
            <div className="mt-1.5 text-2xl font-bold tracking-tight">
              {totalSubmissionsCount}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <Users className="h-3.5 w-3.5 text-primary" />
              Participants
            </div>
            <div className="mt-1.5 text-2xl font-bold tracking-tight">
              {totalParticipantsCount}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Latest Community Activity */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">Latest Activity</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {activity.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              No community activity yet. Be the first to submit a request!
            </p>
          ) : (
            activity.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 border-b pb-3 last:border-b-0 last:pb-0"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
                    {item.type === 'vote' ? (
                      <ThumbsUp className="h-3.5 w-3.5" />
                    ) : (
                      <MessageSquarePlus className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{item.title}</p>
                    <p className="text-xs text-muted-foreground">{item.actorLabel}</p>
                  </div>
                </div>
                <span className="shrink-0 text-xs text-muted-foreground">{item.timestamp}</span>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Footer */}
      <p className="pt-1 text-center text-xs text-muted-foreground">
        {appConfig.branding.footerText}
      </p>
    </div>
  );
};
