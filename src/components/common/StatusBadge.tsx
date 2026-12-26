import React from 'react';
import { Badge } from '@/components/ui/badge';
import type { SuggestionStatus } from '@/types';

interface StatusBadgeProps {
  status: SuggestionStatus;
}

const STATUS_MAP: Record<
  SuggestionStatus,
  { label: string; variant: 'success' | 'warning' | 'destructive' }
> = {
  approved: { label: 'Approved', variant: 'success' },
  pending: { label: 'Pending', variant: 'warning' },
  rejected: { label: 'Rejected', variant: 'destructive' },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const config = STATUS_MAP[status];
  return <Badge variant={config.variant}>{config.label}</Badge>;
};
