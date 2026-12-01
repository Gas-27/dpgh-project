import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { classifyFailure, extractFailureReason } from "@/lib/failedFulfillment";

const PREVIEW_LENGTH = 80;

export default function FailedOrderReasonCell({ apiResponse }: { apiResponse: string | null | undefined }) {
  const [expanded, setExpanded] = useState(false);
  const reason = extractFailureReason(apiResponse);
  const tag = classifyFailure(apiResponse, reason);
  const isLong = reason.length > PREVIEW_LENGTH;
  const preview = isLong ? `${reason.slice(0, PREVIEW_LENGTH)}…` : reason;

  return (
    <div className="flex min-w-48 max-w-72 flex-col items-start gap-1">
      <Badge className={`${tag.className} text-xs`}>{tag.label}</Badge>
      {reason ? (
        expanded ? (
          <pre className="max-h-40 w-full overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted p-2 text-xs text-foreground">{reason}</pre>
        ) : (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <p className="cursor-help break-words text-xs text-muted-foreground">{preview}</p>
              </TooltipTrigger>
              {isLong && <TooltipContent className="max-w-sm whitespace-pre-wrap break-words">{reason}</TooltipContent>}
            </Tooltip>
          </TooltipProvider>
        )
      ) : (
        <p className="text-xs text-muted-foreground">No reason recorded</p>
      )}
      {isLong && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="text-xs font-medium text-primary hover:underline">
          {expanded ? "Hide" : "View full"}
        </button>
      )}
    </div>
  );
}
