import type { ApplicationConfig, CampaignConfig } from '@/types';

export const DEFAULT_APPLICATION_CONFIG: ApplicationConfig = {
  applicationId: 'app_community_requests',
  applicationName: 'Community Requests',
  description:
    'Shape what we build next. Submit requests, explore popular ideas, and track community priorities in real time.',
  welcomeMessage:
    'Welcome! Pick an active campaign below to submit your request or browse what the community is asking for.',
  defaultLanguage: 'en',
  activeTemplateId: 'loader_requests',
  branding: {
    logoText: 'CR',
    primaryColor: '#007AFF',
    secondaryColor: '#5856D6',
    theme: 'system',
    footerText: 'Powered by Community Requests Platform',
  },
  resultsSettings: {
    showCounts: true,
    showPercentages: true,
    showDates: true,
    showApprovalStatus: true,
    defaultSort: 'popular',
    refreshIntervalSeconds: 30,
  },
};

export const INITIAL_CAMPAIGNS: CampaignConfig[] = [
  {
    campaignId: 'loader_requests',
    applicationId: 'app_community_requests',
    title: 'Which loader would you like us to add?',
    description:
      'Submit your preferred loader name. Your suggestion helps determine our next community priority.',
    badgeText: 'Active Campaign',
    submitButtonText: 'Submit Request',
    visibility: 'all',
    identityVisibility: 'hidden',
    moderationMode: 'auto_approve',
    duplicateRule: 'merge',
    votingConfig: {
      enabled: true,
      onePerUser: true,
      allowChange: true,
      allowMultiple: false,
      anonymous: true,
      publicResults: true,
    },
    submissionLimits: {
      maxPerUser: 5,
      maxTotal: null,
      closingDate: null,
    },
    status: 'active',
    createdAt: '2026-12-01T08:00:00Z',
    formSchema: [
      {
        id: 'field_loader_name',
        name: 'loader_name',
        label: 'Loader name',
        type: 'text',
        placeholder: 'e.g., Loader Alpha, Velocity Loader...',
        helperText: 'Enter the exact name of the loader you want added.',
        required: true,
        isPrimarySuggestionField: true,
        validation: {
          minLength: 2,
          maxLength: 80,
        },
      },
      {
        id: 'field_category',
        name: 'category',
        label: 'Category',
        type: 'category',
        placeholder: 'Select a category',
        required: false,
        isCategoryField: true,
        options: [
          { label: 'Universal', value: 'Universal' },
          { label: 'Game Specific', value: 'Game Specific' },
          { label: 'Utility / Tools', value: 'Utility' },
          { label: 'Performance', value: 'Performance' },
        ],
      },
      {
        id: 'field_additional_details',
        name: 'additional_details',
        label: 'Additional details',
        type: 'textarea',
        placeholder: 'Version, platform compatibility, or official link...',
        helperText: 'Optional context that helps our team evaluate the loader.',
        required: false,
        validation: {
          maxLength: 400,
        },
      },
      {
        id: 'field_reason',
        name: 'reason',
        label: 'Reason for requesting',
        type: 'textarea',
        placeholder: 'Why would this loader be valuable for the community?',
        required: false,
        validation: {
          maxLength: 400,
        },
      },
    ],
  },
];
