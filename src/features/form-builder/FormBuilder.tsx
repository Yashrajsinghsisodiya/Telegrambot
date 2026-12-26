import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Copy,
  FilePlus2,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import { CAMPAIGN_TEMPLATES } from '@/config/templates/presets';
import { apiClient } from '@/services/api/ApiClient';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import type {
  CampaignConfig,
  CampaignStatus,
  DuplicateRule,
  FormFieldSchema,
  FormFieldType,
  ModerationMode,
  VisibilityMode,
} from '@/types';

const FIELD_TYPES: { label: string; value: FormFieldType }[] = [
  { label: 'Short Text', value: 'text' },
  { label: 'Long Text', value: 'textarea' },
  { label: 'Dropdown', value: 'select' },
  { label: 'Multiple Selection', value: 'multiselect' },
  { label: 'Single Selection', value: 'single_select' },
  { label: 'Number', value: 'number' },
  { label: 'Email', value: 'email' },
  { label: 'URL', value: 'url' },
  { label: 'Checkbox', value: 'checkbox' },
  { label: 'Radio Buttons', value: 'radio' },
  { label: 'Date', value: 'date' },
  { label: 'Custom Category', value: 'category' },
];

interface FormBuilderProps {
  campaigns: CampaignConfig[];
  onCampaignsChanged: () => Promise<void>;
}

export const FormBuilder: React.FC<FormBuilderProps> = ({
  campaigns,
  onCampaignsChanged,
}) => {
  const [selectedId, setSelectedId] = useState<string>(campaigns[0]?.campaignId || '');
  const [draft, setDraft] = useState<CampaignConfig | null>(
    campaigns[0] ? structuredClone(campaigns[0]) : null
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('feature_requests');
  const [showJson, setShowJson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectCampaign = (campaign: CampaignConfig) => {
    setSelectedId(campaign.campaignId);
    setDraft(structuredClone(campaign));
    setStatusMsg(null);
    setErrorMsg(null);
  };

  const handleCreateFromTemplate = async () => {
    const tpl =
      CAMPAIGN_TEMPLATES.find((t) => t.templateId === selectedTemplateId) ??
      CAMPAIGN_TEMPLATES[0];
    setSaving(true);
    setErrorMsg(null);
    try {
      const created = await apiClient.createCampaign(structuredClone(tpl.campaign));
      await onCampaignsChanged();
      selectCampaign(created);
      setStatusMsg(`Created "${created.title}" from ${tpl.name}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async () => {
    if (!draft) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const copyPayload: Omit<CampaignConfig, 'campaignId' | 'applicationId' | 'createdAt'> = {
        title: `${draft.title} (Copy)`,
        description: draft.description,
        badgeText: draft.badgeText,
        submitButtonText: draft.submitButtonText,
        formSchema: structuredClone(draft.formSchema),
        visibility: draft.visibility,
        identityVisibility: draft.identityVisibility,
        moderationMode: draft.moderationMode,
        duplicateRule: draft.duplicateRule,
        votingConfig: structuredClone(draft.votingConfig),
        submissionLimits: structuredClone(draft.submissionLimits),
        status: 'paused',
      };
      const created = await apiClient.createCampaign(copyPayload);
      await onCampaignsChanged();
      selectCampaign(created);
      setStatusMsg('Campaign duplicated');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to duplicate campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await apiClient.updateCampaign(draft.campaignId, draft);
      await onCampaignsChanged();
      setStatusMsg('Campaign saved');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save campaign');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!draft || campaigns.length <= 1) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await apiClient.deleteCampaign(draft.campaignId);
      await onCampaignsChanged();
      const next = campaigns.find((c) => c.campaignId !== draft.campaignId) ?? null;
      if (next) selectCampaign(next);
      setStatusMsg('Campaign deleted');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete campaign');
    } finally {
      setSaving(false);
    }
  };

  const addField = () => {
    if (!draft) return;
    const idx = draft.formSchema.length + 1;
    const newField: FormFieldSchema = {
      id: `field_${Date.now()}`,
      name: `custom_field_${idx}`,
      label: `Field ${idx}`,
      type: 'text',
      placeholder: 'Enter value...',
      required: false,
    };
    setDraft({ ...draft, formSchema: [...draft.formSchema, newField] });
  };

  const updateField = (index: number, patch: Partial<FormFieldSchema>) => {
    if (!draft) return;
    const next = draft.formSchema.map((f, i) => (i === index ? { ...f, ...patch } : f));
    setDraft({ ...draft, formSchema: next });
  };

  const moveField = (index: number, dir: -1 | 1) => {
    if (!draft) return;
    const target = index + dir;
    if (target < 0 || target >= draft.formSchema.length) return;
    const next = [...draft.formSchema];
    [next[index], next[target]] = [next[target], next[index]];
    setDraft({ ...draft, formSchema: next });
  };

  const removeField = (index: number) => {
    if (!draft || draft.formSchema.length <= 1) return;
    setDraft({
      ...draft,
      formSchema: draft.formSchema.filter((_, i) => i !== index),
    });
  };

  return (
    <div className="space-y-4">
      {/* Create from Template */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Multi-Campaign Form Builder</CardTitle>
          <CardDescription>
            Create or edit independent campaigns from reusable templates without modifying code.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={selectedTemplateId} onValueChange={setSelectedTemplateId}>
              <SelectTrigger className="flex-1">
                <SelectValue placeholder="Choose template" />
              </SelectTrigger>
              <SelectContent>
                {CAMPAIGN_TEMPLATES.map((t) => (
                  <SelectItem key={t.templateId} value={t.templateId}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              onClick={handleCreateFromTemplate}
              disabled={saving}
              className="gap-1.5"
            >
              <FilePlus2 className="h-4 w-4" />
              New Campaign
            </Button>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-1">
            {campaigns.map((c) => (
              <button
                key={c.campaignId}
                type="button"
                onClick={() => selectCampaign(c)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                  c.campaignId === selectedId
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'bg-background hover:bg-accent'
                }`}
              >
                <span>{c.title}</span>
                <Badge variant="secondary" className="px-1.5 py-0 text-[10px] capitalize">
                  {c.status}
                </Badge>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {statusMsg}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-medium text-destructive">
          {errorMsg}
        </div>
      )}

      {draft && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Edit Campaign</CardTitle>
              <div className="flex items-center gap-1.5">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowJson((s) => !s)}
                  className="gap-1"
                >
                  <Code2 className="h-3.5 w-3.5" />
                  {showJson ? 'Visual' : 'JSON'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleDuplicate}
                  disabled={saving}
                  className="gap-1"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Duplicate
                </Button>
                {campaigns.length > 1 && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleDelete}
                    disabled={saving}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {showJson ? (
              <pre className="max-h-96 overflow-auto rounded-xl bg-muted p-3 text-xs">
                {JSON.stringify(
                  {
                    title: draft.title,
                    description: draft.description,
                    fields: draft.formSchema,
                  },
                  null,
                  2
                )}
              </pre>
            ) : (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Campaign Title</Label>
                    <Input
                      value={draft.title}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <Select
                      value={draft.status}
                      onValueChange={(v) => setDraft({ ...draft, status: v as CampaignStatus })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="active">Active</SelectItem>
                        <SelectItem value="paused">Paused</SelectItem>
                        <SelectItem value="closed">Closed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Description</Label>
                  <Textarea
                    value={draft.description}
                    onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <Label>Moderation</Label>
                    <Select
                      value={draft.moderationMode}
                      onValueChange={(v) =>
                        setDraft({ ...draft, moderationMode: v as ModerationMode })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="auto_approve">Auto Approve</SelectItem>
                        <SelectItem value="manual">Manual Review</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Duplicate Rule</Label>
                    <Select
                      value={draft.duplicateRule}
                      onValueChange={(v) =>
                        setDraft({ ...draft, duplicateRule: v as DuplicateRule })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="merge">Merge Duplicates</SelectItem>
                        <SelectItem value="block">Block Duplicates</SelectItem>
                        <SelectItem value="allow">Allow Separate</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label>Results Visibility</Label>
                    <Select
                      value={draft.visibility}
                      onValueChange={(v) =>
                        setDraft({ ...draft, visibility: v as VisibilityMode })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Submissions</SelectItem>
                        <SelectItem value="approved_only">Approved Only</SelectItem>
                        <SelectItem value="aggregated_only">Aggregated Only</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Max Submissions Per User (blank = unlimited)</Label>
                    <Input
                      type="number"
                      min={1}
                      value={draft.submissionLimits.maxPerUser ?? ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          submissionLimits: {
                            ...draft.submissionLimits,
                            maxPerUser: e.target.value ? Number(e.target.value) : null,
                          },
                        })
                      }
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-xl border p-3">
                    <div>
                      <p className="text-sm font-medium">Enable Voting</p>
                      <p className="text-xs text-muted-foreground">
                        Separate from form submissions
                      </p>
                    </div>
                    <Switch
                      checked={draft.votingConfig.enabled}
                      onCheckedChange={(checked) =>
                        setDraft({
                          ...draft,
                          votingConfig: { ...draft.votingConfig, enabled: checked },
                        })
                      }
                    />
                  </div>
                </div>

                {/* Fields List */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">
                      Form Fields ({draft.formSchema.length})
                    </Label>
                    <Button type="button" size="sm" variant="outline" onClick={addField} className="gap-1">
                      <Plus className="h-3.5 w-3.5" />
                      Add Field
                    </Button>
                  </div>

                  {draft.formSchema.map((field, idx) => (
                    <div key={field.id} className="rounded-xl border bg-muted/20 p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-muted-foreground">
                          Field #{idx + 1} ({field.name})
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            disabled={idx === 0}
                            onClick={() => moveField(idx, -1)}
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            disabled={idx === draft.formSchema.length - 1}
                            onClick={() => moveField(idx, 1)}
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7 text-destructive"
                            disabled={draft.formSchema.length <= 1}
                            onClick={() => removeField(idx)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          value={field.label}
                          placeholder="Label"
                          onChange={(e) => updateField(idx, { label: e.target.value })}
                        />
                        <Select
                          value={field.type}
                          onValueChange={(v) => updateField(idx, { type: v as FormFieldType })}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {FIELD_TYPES.map((ft) => (
                              <SelectItem key={ft.value} value={ft.value}>
                                {ft.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <Input
                          value={field.placeholder || ''}
                          placeholder="Placeholder"
                          onChange={(e) => updateField(idx, { placeholder: e.target.value })}
                        />
                        <div className="flex items-center justify-between rounded-xl border bg-background px-3 py-2">
                          <span className="text-xs font-medium">Required</span>
                          <Switch
                            checked={Boolean(field.required)}
                            onCheckedChange={(checked) => updateField(idx, { required: checked })}
                          />
                        </div>
                      </div>

                      {(field.type === 'select' ||
                        field.type === 'multiselect' ||
                        field.type === 'single_select' ||
                        field.type === 'radio' ||
                        field.type === 'category') && (
                        <Input
                          value={(field.options ?? []).map((o) => o.label).join(', ')}
                          placeholder="Comma-separated options (e.g. Option A, Option B)"
                          onChange={(e) => {
                            const opts = e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .map((s) => ({ label: s, value: s }));
                            updateField(idx, { options: opts });
                          }}
                        />
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}

            <Button type="button" className="w-full gap-2" onClick={handleSave} disabled={saving}>
              <Save className="h-4 w-4" />
              {saving ? 'Saving...' : 'Save Campaign Changes'}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
};
