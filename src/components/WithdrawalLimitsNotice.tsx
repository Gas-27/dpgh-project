import { useQuery } from "@tanstack/react-query";
import { fetchWithdrawalLimits, formatLimitsLine, type WithdrawalRole } from "@/lib/withdrawalControls";

interface WithdrawalLimitsNoticeProps {
  role: WithdrawalRole;
  className?: string;
}

/** Shows the current per-withdrawal limits. Fetches fresh each time the form that contains it opens. */
export default function WithdrawalLimitsNotice({ role, className }: WithdrawalLimitsNoticeProps) {
  const { data } = useQuery({
    queryKey: ["withdrawal-limits", role],
    queryFn: () => fetchWithdrawalLimits(role),
    staleTime: 0,
    refetchOnMount: "always",
  });

  if (!data) return null;
  return <p className={className ?? "text-xs text-muted-foreground"}>{formatLimitsLine(data)}</p>;
}
