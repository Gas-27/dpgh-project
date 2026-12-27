import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CHECKING_NUMBER_TEXT, NOT_ELIGIBLE_TITLE, type InstantCheckState } from "@/lib/mtnInstant";

interface MtnInstantCheckNoticeProps {
  state: InstantCheckState;
  onRetry: () => void;
}

const MtnInstantCheckNotice = ({ state, onRetry }: MtnInstantCheckNoticeProps) => {
  if (state.status === "checking") {
    return (
      <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        {CHECKING_NUMBER_TEXT}
      </p>
    );
  }

  if (state.status === "blocked") {
    const notEligible = state.code === "NOT_ELIGIBLE";
    return (
      <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
        <div className="space-y-1">
          {notEligible && <p className="font-semibold">{NOT_ELIGIBLE_TITLE}</p>}
          <p>{state.message}</p>
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div role="alert" className="space-y-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        <p>{state.message}</p>
        <Button type="button" size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="mr-1 h-3.5 w-3.5" />
          Try again
        </Button>
      </div>
    );
  }

  return null;
};

export default MtnInstantCheckNotice;
