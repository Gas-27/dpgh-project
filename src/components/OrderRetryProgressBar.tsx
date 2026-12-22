import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export type OrderRetryJob = {
  job_id: string;
  status: "running" | "stopped" | "done";
  created_at: string;
  finished_at: string | null;
  total: number;
  processed: number;
  sent: number;
  failed: number;
  skipped: number;
  cancelled: number;
  remaining: number;
  last_error: string | null;
};

type Props = {
  job: OrderRetryJob | null;
  stopping: boolean;
  onStop: () => void;
};

export default function OrderRetryProgressBar({ job, stopping, onStop }: Props) {
  if (!job || job.status !== "running") return null;
  const percent = job.total > 0 ? Math.min(100, Math.round((job.processed / job.total) * 100)) : 0;

  return (
    <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 p-3 space-y-2" role="status" aria-live="polite">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2 min-w-0">
          <Loader2 className="h-4 w-4 mt-0.5 shrink-0 animate-spin text-cyan-400" />
          <p className="text-sm font-medium text-foreground break-words">
            Retrying {job.processed}/{job.total} - {job.sent} sent, {job.failed} failed, {job.skipped} skipped
          </p>
        </div>
        <Button size="sm" variant="outline" className="self-start sm:self-auto shrink-0" onClick={onStop} disabled={stopping}>
          {stopping ? "Stopping..." : "Stop"}
        </Button>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-cyan-500 transition-all" style={{ width: `${percent}%` }} />
      </div>
      <p className="text-xs text-muted-foreground">You can leave this page, it keeps running.</p>
    </div>
  );
}
