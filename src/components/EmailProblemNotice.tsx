import { Button } from "@/components/ui/button";
import { getSuggestedDomain } from "@/lib/emailCheck";

interface EmailProblemNoticeProps {
  id?: string;
  message: string | null;
  onUseSuggestion: (domain: string) => void;
}

export function EmailProblemNotice({ id, message, onUseSuggestion }: EmailProblemNoticeProps) {
  if (!message) return null;
  const domain = getSuggestedDomain(message);

  return (
    <div id={id} role="alert" className="mt-1 flex flex-wrap items-center gap-2 text-sm text-destructive">
      <span>{message}</span>
      {domain && (
        <Button type="button" size="sm" variant="outline" className="h-7 px-2" onClick={() => onUseSuggestion(domain)}>
          Use @{domain}
        </Button>
      )}
    </div>
  );
}
