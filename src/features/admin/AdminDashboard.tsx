import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  BarChart3,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  Shield,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAppConfig } from '@/app/providers/AppConfigProvider';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { FormBuilder } from '@/features/form-builder/FormBuilder';
import { AppSettingsPanel } from '@/features/settings/AppSettingsPanel';
import { apiClient } from '@/services/api/ApiClient';
import type { AnalyticsSummary, CampaignConfig, SubmissionRecord, UserRecord } from '@/types';

export const AdminDashboard: React.FC = () => {
  const { appConfig, adminRole, refreshAll } = useAppConfig();

  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [campaigns, setCampaigns] = useState<CampaignConfig[]>([]);

  const [filterCampaign, setFilterCampaign] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    try {
      const [dash, subs, usrs, cmps] = await Promise.all([
        apiClient.getAdminDashboard(filterCampaign),
        apiClient.getAdminSubmissions({
          campaignId: filterCampaign,
          status: filterStatus,
          search: searchQuery || undefined,
        }),
        apiClient.getAdminUsers(),
        apiClient.getAdminCampaigns(),
      ]);
      setAnalytics(dash.analytics);
      setSubmissions(subs);
      setUsers(usrs);
      setCampaigns(cmps);
      setActionError(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to load admin data');
    }
  }, [filterCampaign, filterStatus, searchQuery]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleModerate = async (id: string, action: 'approve' | 'reject') => {
    try {
      if (action === 'approve') {
        await apiClient.approveSubmission(id);
      } else {
        await apiClient.rejectSubmission(id);
      }
      await loadAdminData();
      await refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Moderation failed');
    }
  };

  const handleSaveEdit = async (id: string) => {
    if (!editName.trim()) return;
    try {
      await apiClient.editSubmission(id, { suggestionName: editName.trim() });
      setEditingId(null);
      await loadAdminData();
      await refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Edit failed');
    }
  };

  const handleDeleteSubmission = async (id: string) => {
    try {
      await apiClient.deleteSubmission(id);
      await loadAdminData();
      await refreshAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleToggleUserStatus = async (user: UserRecord) => {
    try {
      await apiClient.updateAdminUser(user.telegramUserId, {
        status: user.status === 'blocked' ? 'active' : 'blocked',
      });
      await loadAdminData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'User update failed');
    }
  };

  const handleExportCsv = async () => {
    try {
      const token = sessionStorage.getItem('tma_session_token');
      const res = await fetch(apiClient.exportCsvUrl(filterCampaign), {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'submissions.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setActionError('CSV export failed');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold tracking-tight flex items-center gap-2">
            <Shield className="h-5 w-5 text-primary" />
            Admin Dashboard
          </h2>
          <p className="text-xs text-muted-foreground">
            Role: <strong className="capitalize text-foreground">{adminRole || 'admin'}</strong>
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={handleExportCsv} className="gap-1.5">
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </div>

      {actionError && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
          {actionError}
        </div>
      )}

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="w-full justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="moderation">Submissions</TabsTrigger>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="builder">Form Builder</TabsTrigger>
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        {/* OVERVIEW & ANALYTICS */}
        <TabsContent value="overview" className="space-y-4">
          {analytics && (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Card>
                  <CardContent className="p-3.5">
                    <p className="text-xs text-muted-foreground">Total Users</p>
                    <p className="mt-1 text-xl font-bold">{analytics.totalUsers}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3.5">
                    <p className="text-xs text-muted-foreground">Submissions</p>
                    <p className="mt-1 text-xl font-bold">{analytics.totalSubmissions}</p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3.5">
                    <p className="text-xs text-muted-foreground">Active Campaigns</p>
                    <p className="mt-1 text-xl font-bold">
                      {analytics.activeCampaigns}/{analytics.totalCampaigns}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3.5">
                    <p className="text-xs text-muted-foreground">Total Votes</p>
                    <p className="mt-1 text-xl font-bold">{analytics.totalVotes}</p>
                  </CardContent>
                </Card>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-[11px] text-muted-foreground">Pending</p>
                    <p className="text-lg font-bold text-amber-500">
                      {analytics.pendingSubmissions}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-[11px] text-muted-foreground">Approved</p>
                    <p className="text-lg font-bold text-emerald-500">
                      {analytics.approvedSuggestions}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-3 text-center">
                    <p className="text-[11px] text-muted-foreground">Rejected</p>
                    <p className="text-lg font-bold text-destructive">
                      {analytics.rejectedSuggestions}
                    </p>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Campaign Breakdown
                  </CardTitle>
                  <CardDescription>
                    Approval rate: {analytics.approvalRate}% · Rejection rate:{' '}
                    {analytics.rejectionRate}%
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {analytics.campaignBreakdown.map((cb) => (
                    <div
                      key={cb.campaignId}
                      className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs"
                    >
                      <span className="font-medium truncate pr-2">{cb.title}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {cb.submissions} req · {cb.votes} votes
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        {/* SUBMISSION MODERATION */}
        <TabsContent value="moderation" className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-3">
            <Input
              placeholder="Search submissions..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            <Select value={filterCampaign} onValueChange={setFilterCampaign}>
              <SelectTrigger className="text-xs">
                <SelectValue placeholder="All Campaigns" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Campaigns</SelectItem>
                {campaigns.map((c) => (
                  <SelectItem key={c.campaignId} value={c.campaignId}>
                    {c.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="text-xs">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {submissions.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                No submissions match your filters.
              </CardContent>
            </Card>
          ) : (
            submissions.map((sub) => (
              <Card key={sub.submissionId}>
                <CardContent className="p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {editingId === sub.submissionId ? (
                        <div className="flex items-center gap-1.5">
                          <Input
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-8 text-xs"
                          />
                          <Button
                            size="sm"
                            className="h-8"
                            onClick={() => handleSaveEdit(sub.submissionId)}
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-8"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <p className="font-semibold text-sm truncate">{sub.suggestionName}</p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        User #{sub.telegramUserId}
                        {sub.telegramUsername ? ` (@${sub.telegramUsername})` : ''} ·{' '}
                        {new Date(sub.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <StatusBadge status={sub.status} />
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 text-xs"
                      onClick={() => handleModerate(sub.submissionId, 'approve')}
                    >
                      <Check className="h-3 w-3 text-emerald-500" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 text-xs"
                      onClick={() => handleModerate(sub.submissionId, 'reject')}
                    >
                      <X className="h-3 w-3 text-destructive" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 text-xs"
                      onClick={() => {
                        setEditingId(sub.submissionId);
                        setEditName(sub.suggestionName);
                      }}
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 text-xs"
                      onClick={async () => {
                        await apiClient.editSubmission(sub.submissionId, { isFeatured: true });
                        await loadAdminData();
                        await refreshAll();
                      }}
                    >
                      <Sparkles className="h-3 w-3 text-amber-500" />
                      Feature
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 gap-1 text-xs text-destructive"
                      onClick={() => handleDeleteSubmission(sub.submissionId)}
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* USER MANAGEMENT */}
        <TabsContent value="users" className="space-y-3">
          {users.length === 0 ? (
            <Card>
              <CardContent className="p-6 text-center text-sm text-muted-foreground">
                No registered users yet.
              </CardContent>
            </Card>
          ) : (
            users.map((u) => (
              <Card key={u.telegramUserId}>
                <CardContent className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Users className="h-4 w-4 text-primary shrink-0" />
                      <p className="text-sm font-semibold truncate">
                        {u.firstName} {u.username ? `(@${u.username})` : ''}
                      </p>
                      <Badge variant={u.status === 'blocked' ? 'destructive' : 'success'}>
                        {u.status}
                      </Badge>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      ID: {u.telegramUserId} · {u.totalSubmissions} submissions · {u.totalVotes}{' '}
                      votes
                    </p>
                  </div>

                  <Button
                    size="sm"
                    variant={u.status === 'blocked' ? 'outline' : 'destructive'}
                    className="h-8 gap-1 text-xs shrink-0"
                    onClick={() => handleToggleUserStatus(u)}
                  >
                    {u.status === 'blocked' ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Unblock
                      </>
                    ) : (
                      <>
                        <Ban className="h-3.5 w-3.5" />
                        Block
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* FORM BUILDER */}
        <TabsContent value="builder">
          <FormBuilder
            campaigns={campaigns}
            onCampaignsChanged={async () => {
              await loadAdminData();
              await refreshAll();
            }}
          />
        </TabsContent>

        {/* APPLICATION & CHANNEL SETTINGS */}
        <TabsContent value="settings">
          <AppSettingsPanel
            appConfig={appConfig}
            campaigns={campaigns}
            onUpdated={async () => {
              await loadAdminData();
              await refreshAll();
            }}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
};
