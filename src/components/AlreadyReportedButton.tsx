import { CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AlreadyReportedButton() {
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted-foreground">
        A report has already been sent for this number. Our team is working on it.
      </p>
      <Button size="sm" variant="outline" disabled className="gap-1.5">
        <CheckCircle className="h-3.5 w-3.5" /> Already Reported
      </Button>
    </div>
  );
}
