import { z } from 'zod';

export const formFieldTypeSchema = z.enum([
  'text',
  'textarea',
  'select',
  'multiselect',
  'single_select',
  'number',
  'email',
  'url',
  'checkbox',
  'radio',
  'date',
  'category',
]);

export const fieldOptionSchema = z.object({
  label: z.string().min(1),
  value: z.string().min(1),
});

export const fieldValidationSchema = z
  .object({
    minLength: z.number().int().nonnegative().optional(),
    maxLength: z.number().int().positive().optional(),
    min: z.number().optional(),
    max: z.number().optional(),
    pattern: z.string().optional(),
    patternMessage: z.string().optional(),
  })
  .optional();

export const formFieldSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  label: z.string().min(1),
  type: formFieldTypeSchema,
  placeholder: z.string().optional(),
  helperText: z.string().optional(),
  required: z.boolean().optional(),
  options: z.array(fieldOptionSchema).optional(),
  validation: fieldValidationSchema,
  defaultValue: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
  isPrimarySuggestionField: z.boolean().optional(),
  isCategoryField: z.boolean().optional(),
});

export const campaignInputSchema = z.object({
  title: z.string().min(2).max(160),
  description: z.string().max(1000).default(''),
  badgeText: z.string().max(60).optional(),
  submitButtonText: z.string().min(1).max(60).default('Submit'),
  formSchema: z.array(formFieldSchema).min(1),
  visibility: z.enum(['all', 'approved_only', 'aggregated_only']).default('all'),
  identityVisibility: z.enum(['hidden', 'visible']).default('hidden'),
  moderationMode: z.enum(['auto_approve', 'manual']).default('auto_approve'),
  duplicateRule: z.enum(['merge', 'block', 'allow']).default('merge'),
  votingConfig: z.object({
    enabled: z.boolean(),
    onePerUser: z.boolean(),
    allowChange: z.boolean(),
    allowMultiple: z.boolean(),
    anonymous: z.boolean(),
    publicResults: z.boolean(),
    startDate: z.string().nullable().optional(),
    endDate: z.string().nullable().optional(),
  }),
  submissionLimits: z.object({
    maxPerUser: z.number().int().positive().nullable(),
    maxTotal: z.number().int().positive().nullable(),
    closingDate: z.string().nullable(),
  }),
  status: z.enum(['active', 'paused', 'closed']).default('active'),
});

export const submitSuggestionSchema = z.object({
  campaignId: z.string().min(1),
  values: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.boolean(), z.array(z.string())])
  ),
});

export const voteInputSchema = z.object({
  campaignId: z.string().min(1),
  suggestionId: z.string().min(1),
});

export const adminSubmissionPatchSchema = z.object({
  suggestionName: z.string().min(1).max(160).optional(),
  category: z.string().max(80).nullable().optional(),
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  isFeatured: z.boolean().optional(),
});

export const mergeSuggestionsSchema = z.object({
  campaignId: z.string().min(1),
  sourceSuggestionIds: z.array(z.string().min(1)).min(1),
  targetSuggestionId: z.string().min(1),
});

export const adminUserPatchSchema = z.object({
  status: z.enum(['active', 'blocked']).optional(),
  customSubmissionLimit: z.number().int().positive().nullable().optional(),
});
