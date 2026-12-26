import React from 'react';
import { cn } from '@/lib/utils';

export const SkeletonCard: React.FC<{ className?: string }> = ({ className }) => (
  <div className={cn('animate-pulse rounded-2xl border bg-card p-5', className)}>
    <div className="flex items-center justify-between gap-3">
      <div className="h-4 w-1/2 rounded-md bg-muted" />
      <div className="h-5 w-16 rounded-full bg-muted" />
    </div>
    <div className="mt-3 h-3 w-3/4 rounded-md bg-muted" />
    <div className="mt-4 h-2 w-full rounded-full bg-muted" />
  </div>
);
