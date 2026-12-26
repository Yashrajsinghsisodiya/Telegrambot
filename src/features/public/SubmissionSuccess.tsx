import React from 'react';
import { BarChart3, CheckCircle2, PlusCircle } from 'lucide-react';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { SuggestionResult } from '@/types';

interface SubmissionSuccessProps {
  suggestion: SuggestionResult;
  onViewResults: () => void;
  onSubmitAnother: () => void;
}

export const SubmissionSuccess: React.FC<SubmissionSuccessProps> = ({
  suggestion,
  onViewResults,
  onSubmitAnother,
}) => {
  return (
    <div className="space-y-4 py-4">
      <Card className="border-emerald-500/30">
        <CardContent className="flex flex-col items-center p-6 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-8 w-8" />
          </div>

          <h2 className="text-xl font-bold tracking-tight">Request Submitted!</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Your suggestion has been recorded and added to the community queue.
          </p>

          <div className="mt-5 w-full rounded-2xl border bg-muted/40 p-4 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Submitted Suggestion
              </span>
              <StatusBadge status={suggestion.status} />
            </div>
            <p className="mt-1.5 text-base font-semibold">{suggestion.suggestionName}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {suggestion.category && (
                <Badge variant="secondary">{suggestion.category}</Badge>
              )}
              <span className="text-xs text-muted-foreground">
                Total requests: <strong>{suggestion.totalRequests}</strong>
              </span>
            </div>
          </div>

          <div className="mt-6 grid w-full gap-2.5">
            <Button size="lg" className="w-full gap-2" onClick={onViewResults}>
              <BarChart3 className="h-4 w-4" />
              Explore Community Results
            </Button>
            <Button
              variant="outline"
              size="lg"
              className="w-full gap-2"
              onClick={onSubmitAnother}
            >
              <PlusCircle className="h-4 w-4" />
              Submit Another Request
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
