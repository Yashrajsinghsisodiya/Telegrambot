import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Check, Send } from 'lucide-react';
import { useTelegram, telegramBridge } from '@/app/providers/TelegramProvider';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import type { CampaignConfig, FormFieldSchema, FormValues } from '@/types';

interface DynamicFormRendererProps {
  campaign: CampaignConfig;
  onBack: () => void;
  onSubmit: (values: FormValues) => Promise<void>;
}

function getInitialValues(schema: FormFieldSchema[]): FormValues {
  const initial: FormValues = {};
  for (const field of schema) {
    if (field.defaultValue !== undefined) {
      initial[field.name] = field.defaultValue;
    } else if (field.type === 'multiselect') {
      initial[field.name] = [];
    } else if (field.type === 'checkbox') {
      initial[field.name] = false;
    } else {
      initial[field.name] = '';
    }
  }
  return initial;
}

function validateField(field: FormFieldSchema, value: FormValues[string]): string | null {
  if (field.required) {
    if (field.type === 'checkbox' && value !== true) {
      return `${field.label} is required`;
    }
    if (field.type === 'multiselect' && (!Array.isArray(value) || value.length === 0)) {
      return `Select at least one option for ${field.label}`;
    }
    if (typeof value === 'string' && value.trim().length === 0) {
      return `${field.label} is required`;
    }
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    const trimmed = value.trim();
    if (field.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return 'Please enter a valid email address';
    }
    if (field.type === 'url') {
      try {
        new URL(trimmed);
      } catch {
        return 'Please enter a valid URL (e.g., https://example.com)';
      }
    }
    if (field.validation?.minLength && trimmed.length < field.validation.minLength) {
      return `Minimum ${field.validation.minLength} characters required`;
    }
    if (field.validation?.maxLength && trimmed.length > field.validation.maxLength) {
      return `Maximum ${field.validation.maxLength} characters allowed`;
    }
    if (field.validation?.pattern) {
      const regex = new RegExp(field.validation.pattern);
      if (!regex.test(trimmed)) {
        return field.validation.patternMessage || 'Invalid format';
      }
    }
  }

  if (field.type === 'number' && value !== '' && value !== undefined) {
    const num = Number(value);
    if (Number.isNaN(num)) return 'Must be a valid number';
    if (field.validation?.min !== undefined && num < field.validation.min) {
      return `Must be at least ${field.validation.min}`;
    }
    if (field.validation?.max !== undefined && num > field.validation.max) {
      return `Must be at most ${field.validation.max}`;
    }
  }

  return null;
}

export const DynamicFormRenderer: React.FC<DynamicFormRendererProps> = ({
  campaign,
  onBack,
  onSubmit,
}) => {
  const { setBackButton, setMainButton, isTelegram } = useTelegram();
  const [values, setValues] = useState<FormValues>(() => getInitialValues(campaign.formSchema));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    setValues(getInitialValues(campaign.formSchema));
    setErrors({});
    setSubmitError(null);
  }, [campaign]);

  const updateValue = (name: string, nextValue: FormValues[string]) => {
    setValues((prev) => ({ ...prev, [name]: nextValue }));
    if (submitError) setSubmitError(null);
    if (errors[name]) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    }
  };

  const handleSubmit = useCallback(async () => {
    const nextErrors: Record<string, string> = {};
    for (const field of campaign.formSchema) {
      const error = validateField(field, values[field.name]);
      if (error) nextErrors[field.name] = error;
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      telegramBridge.hapticFeedback('error');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await onSubmit(values);
      telegramBridge.hapticFeedback('success');
    } catch (err) {
      telegramBridge.hapticFeedback('error');
      setSubmitError(
        err instanceof Error ? err.message : 'Failed to submit. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [campaign.formSchema, values, onSubmit]);

  useEffect(() => {
    setBackButton(true, onBack);
    return () => setBackButton(false);
  }, [setBackButton, onBack]);

  useEffect(() => {
    setMainButton({
      text: campaign.submitButtonText || 'Submit',
      visible: true,
      onClick: handleSubmit,
    });
    return () => setMainButton({ text: '', visible: false });
  }, [setMainButton, campaign.submitButtonText, handleSubmit]);

  const toggleMultiSelectOption = (fieldName: string, optionValue: string) => {
    const current = Array.isArray(values[fieldName]) ? (values[fieldName] as string[]) : [];
    const exists = current.includes(optionValue);
    const updated = exists
      ? current.filter((v) => v !== optionValue)
      : [...current, optionValue];
    updateValue(fieldName, updated);
  };

  const requiredCount = useMemo(
    () => campaign.formSchema.filter((f) => f.required).length,
    [campaign.formSchema]
  );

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

      <Card>
        <CardHeader>
          <CardTitle>{campaign.title}</CardTitle>
          <CardDescription>{campaign.description}</CardDescription>
          {requiredCount > 0 && (
            <p className="pt-1 text-xs text-muted-foreground">
              Fields marked with <span className="text-destructive">*</span> are required.
            </p>
          )}
        </CardHeader>

        <CardContent>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmit();
            }}
          >
            {campaign.formSchema.map((field) => {
              const error = errors[field.name];
              const value = values[field.name];

              return (
                <div key={field.id} className="space-y-2">
                  {field.type !== 'checkbox' && (
                    <Label htmlFor={field.id} className="flex items-center gap-1">
                      <span>{field.label}</span>
                      {field.required && <span className="text-destructive">*</span>}
                    </Label>
                  )}

                  {(field.type === 'text' ||
                    field.type === 'email' ||
                    field.type === 'url' ||
                    field.type === 'number' ||
                    field.type === 'date') && (
                    <Input
                      id={field.id}
                      type={field.type}
                      placeholder={field.placeholder}
                      value={String(value ?? '')}
                      onChange={(e) => updateValue(field.name, e.target.value)}
                      aria-invalid={Boolean(error)}
                    />
                  )}

                  {field.type === 'textarea' && (
                    <Textarea
                      id={field.id}
                      placeholder={field.placeholder}
                      value={String(value ?? '')}
                      onChange={(e) => updateValue(field.name, e.target.value)}
                      aria-invalid={Boolean(error)}
                    />
                  )}

                  {(field.type === 'select' ||
                    field.type === 'single_select' ||
                    field.type === 'category') && (
                    <Select
                      value={String(value ?? '')}
                      onValueChange={(val) => updateValue(field.name, val)}
                    >
                      <SelectTrigger id={field.id}>
                        <SelectValue placeholder={field.placeholder || 'Select an option'} />
                      </SelectTrigger>
                      <SelectContent>
                        {(field.options ?? []).map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}

                  {field.type === 'radio' && (
                    <RadioGroup
                      value={String(value ?? '')}
                      onValueChange={(val) => updateValue(field.name, val)}
                      className="space-y-2 pt-1"
                    >
                      {(field.options ?? []).map((opt) => (
                        <label
                          key={opt.value}
                          className="flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-sm hover:bg-accent/50"
                        >
                          <RadioGroupItem value={opt.value} id={`${field.id}_${opt.value}`} />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </RadioGroup>
                  )}

                  {field.type === 'multiselect' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {(field.options ?? []).map((opt) => {
                        const selected = Array.isArray(value) && value.includes(opt.value);
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => toggleMultiSelectOption(field.name, opt.value)}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                              selected
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'bg-background hover:bg-accent'
                            }`}
                          >
                            {selected && <Check className="h-3 w-3" />}
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {field.type === 'checkbox' && (
                    <label
                      htmlFor={field.id}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm hover:bg-accent/40"
                    >
                      <Checkbox
                        id={field.id}
                        checked={Boolean(value)}
                        onCheckedChange={(checked) => updateValue(field.name, checked === true)}
                        className="mt-0.5"
                      />
                      <div className="space-y-1">
                        <span className="font-medium leading-none">
                          {field.label}
                          {field.required && <span className="ml-1 text-destructive">*</span>}
                        </span>
                        {field.helperText && (
                          <p className="text-xs text-muted-foreground">{field.helperText}</p>
                        )}
                      </div>
                    </label>
                  )}

                  {field.type !== 'checkbox' && field.helperText && !error && (
                    <p className="text-xs text-muted-foreground">{field.helperText}</p>
                  )}

                  {error && <p className="text-xs font-medium text-destructive">{error}</p>}
                </div>
              );
            })}

            {submitError && (
              <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-medium text-destructive">
                {submitError}
              </div>
            )}

            {!isTelegram && (
              <Button type="submit" size="lg" className="w-full gap-2" disabled={isSubmitting}>
                <Send className="h-4 w-4" />
                {isSubmitting ? 'Submitting...' : campaign.submitButtonText || 'Submit'}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
