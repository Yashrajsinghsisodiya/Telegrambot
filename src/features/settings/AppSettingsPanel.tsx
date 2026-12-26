import React, { useEffect, useState } from 'react';
import { Save, Send } from 'lucide-react';
import { apiClient } from '@/services/api/ApiClient';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type { ApplicationConfig, CampaignConfig, ChannelConfig } from '@/types';

interface AppSettingsPanelProps {
  appConfig: ApplicationConfig;
  campaigns: CampaignConfig[];
  onUpdated: () => Promise<void>;
}

export const AppSettingsPanel: React.FC<AppSettingsPanelProps> = ({
  appConfig,
  campaigns,
  onUpdated,
}) => {
  const [appDraft, setAppDraft] = useState<ApplicationConfig>(structuredClone(appConfig));
  const [channelDraft, setChannelDraft] = useState<ChannelConfig | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAppDraft(structuredClone(appConfig));
  }, [appConfig]);

  useEffect(() => {
    void apiClient
      .getChannelConfig()
      .then(setChannelDraft)
      .catch(() => {
        // Ignore if local mode or unauthorized
      });
  }, []);

  const saveAppSettings = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      await apiClient.updateAppSettings(appDraft);
      await onUpdated();
      setMessage('Application settings saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const saveChannelSettings = async () => {
    if (!channelDraft) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const updated = await apiClient.updateChannelConfig(channelDraft);
      setChannelDraft(updated);
      setMessage('Telegram channel settings saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save channel settings');
    } finally {
      setSaving(false);
    }
  };

  const publishAnnouncement = async (mode: 'announcement' | 'results', updatePrevious = false) => {
    if (!campaigns[0]) return;
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiClient.publishToChannel({
        campaignId: campaigns[0].campaignId,
        mode,
        updatePrevious,
      });
      setMessage(`Published to ${res.chatId} (message #${res.messageId})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish to Telegram channel');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {message && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
          {error}
        </div>
      )}

      {/* Branding & Application Config */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Application & Branding</CardTitle>
          <CardDescription>
            Customize branding, welcome text, colors, and results display without changing code.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Application Name</Label>
              <Input
                value={appDraft.applicationName}
                onChange={(e) =>
                  setAppDraft({ ...appDraft, applicationName: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Logo Text</Label>
              <Input
                value={appDraft.branding.logoText}
                maxLength={4}
                onChange={(e) =>
                  setAppDraft({
                    ...appDraft,
                    branding: { ...appDraft.branding, logoText: e.target.value },
                  })
                }
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Description</Label>
            <Textarea
              value={appDraft.description}
              onChange={(e) => setAppDraft({ ...appDraft, description: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Welcome Message</Label>
            <Textarea
              value={appDraft.welcomeMessage}
              onChange={(e) =>
                setAppDraft({ ...appDraft, welcomeMessage: e.target.value })
              }
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Primary Color</Label>
              <Input
                type="color"
                value={appDraft.branding.primaryColor}
                onChange={(e) =>
                  setAppDraft({
                    ...appDraft,
                    branding: { ...appDraft.branding, primaryColor: e.target.value },
                  })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label>Secondary Color</Label>
              <Input
                type="color"
                value={appDraft.branding.secondaryColor}
                onChange={(e) =>
                  setAppDraft({
                    ...appDraft,
                    branding: { ...appDraft.branding, secondaryColor: e.target.value },
                  })
                }
              />
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-xs font-medium">Show Percentages</span>
              <Switch
                checked={appDraft.resultsSettings.showPercentages}
                onCheckedChange={(checked) =>
                  setAppDraft({
                    ...appDraft,
                    resultsSettings: {
                      ...appDraft.resultsSettings,
                      showPercentages: checked,
                    },
                  })
                }
              />
            </div>
            <div className="flex items-center justify-between rounded-xl border p-3">
              <span className="text-xs font-medium">Show Approval Status</span>
              <Switch
                checked={appDraft.resultsSettings.showApprovalStatus}
                onCheckedChange={(checked) =>
                  setAppDraft({
                    ...appDraft,
                    resultsSettings: {
                      ...appDraft.resultsSettings,
                      showApprovalStatus: checked,
                    },
                  })
                }
              />
            </div>
          </div>

          <Button type="button" className="w-full gap-2" onClick={saveAppSettings} disabled={saving}>
            <Save className="h-4 w-4" />
            Save Application Settings
          </Button>
        </CardContent>
      </Card>

      {/* Telegram Channel Integration */}
      {channelDraft && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Telegram Channel Integration</CardTitle>
            <CardDescription>
              Configure your Telegram bot, Mini App URL, and publish announcements or leaderboards.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Bot Username</Label>
                <Input
                  placeholder="@your_bot"
                  value={channelDraft.botUsername}
                  onChange={(e) =>
                    setChannelDraft({ ...channelDraft, botUsername: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Target Channel ID / @username</Label>
                <Input
                  placeholder="@your_channel"
                  value={channelDraft.channelId}
                  onChange={(e) =>
                    setChannelDraft({ ...channelDraft, channelId: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Mini App Direct URL (https://t.me/bot/app)</Label>
              <Input
                placeholder="https://t.me/your_bot/requests"
                value={channelDraft.miniAppUrl}
                onChange={(e) =>
                  setChannelDraft({ ...channelDraft, miniAppUrl: e.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label>Announcement Template</Label>
              <Textarea
                value={channelDraft.announcementTemplate}
                onChange={(e) =>
                  setChannelDraft({
                    ...channelDraft,
                    announcementTemplate: e.target.value,
                  })
                }
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={saveChannelSettings}
                disabled={saving}
                className="gap-1.5"
              >
                <Save className="h-4 w-4" />
                Save Channel Config
              </Button>
              <Button
                type="button"
                onClick={() => publishAnnouncement('announcement', false)}
                disabled={saving}
                className="gap-1.5"
              >
                <Send className="h-4 w-4" />
                Publish Announcement
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => publishAnnouncement('results', Boolean(channelDraft.lastPublishedMessageId))}
                disabled={saving}
              >
                Publish Results
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
