import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface ProfitEntry {
  created_at: string;
  amount: number;
  note: string | null;
}

interface SubagentProfit {
  total: number;
  today: number;
  this_month: number;
  recent: ProfitEntry[];
}

export const walletEntryLabel = (note: string | null | undefined) =>
  (note ?? "").trim().startsWith("Profit from subagent:") ? "Profit from subagent" : (note ?? "").trim() || "Wallet entry";

const ghs = (n: number) => `GHS ${Number(n || 0).toFixed(2)}`;

export const subagentProfitQueryKey = (storeId: string) => ["agent-subagent-profit", storeId] as const;

export function useSubagentProfit(storeId: string | undefined) {
  return useQuery({
    queryKey: subagentProfitQueryKey(storeId ?? ""),
    enabled: !!storeId,
    staleTime: 30_000,
    queryFn: async (): Promise<SubagentProfit> => {
      const { data, error } = await (supabase as any).rpc("get_agent_subagent_profit", { p_store_id: storeId });
      if (error) throw error;
      const d = (data ?? {}) as Partial<SubagentProfit>;
      return {
        total: Number(d.total ?? 0),
        today: Number(d.today ?? 0),
        this_month: Number(d.this_month ?? 0),
        recent: Array.isArray(d.recent) ? d.recent.map((r) => ({ ...r, amount: Number(r.amount) })) : [],
      };
    },
  });
}

export function SubagentProfitSection({ storeId }: { storeId: string | undefined }) {
  const { data, isLoading, isError } = useSubagentProfit(storeId);

  return (
    <div className="mt-3 rounded border border-yellow-500/30 bg-yellow-500/10 p-3 text-xs">
      <p className="font-semibold text-yellow-300">Profit from subagents (added to My Wallet)</p>
      {isLoading && <p className="mt-2 text-muted-foreground">Loading...</p>}
      {isError && <p className="mt-2 text-muted-foreground">Could not load subagent profit.</p>}
      {data && (
        <>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div><p className="text-muted-foreground">Today</p><p className="font-bold text-foreground">{ghs(data.today)}</p></div>
            <div><p className="text-muted-foreground">This month</p><p className="font-bold text-foreground">{ghs(data.this_month)}</p></div>
            <div><p className="text-muted-foreground">Total</p><p className="font-bold text-foreground">{ghs(data.total)}</p></div>
          </div>
          {data.recent.length > 0 && (
            <ul className="mt-3 space-y-1">
              {data.recent.map((r, i) => (
                <li key={`${r.created_at}-${i}`} className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-muted-foreground">
                    {new Date(r.created_at).toLocaleDateString()} - {walletEntryLabel(r.note)}
                  </span>
                  <span className={`shrink-0 font-semibold ${r.amount < 0 ? "text-red-400" : "text-green-400"}`}>
                    {r.amount < 0 ? "-" : "+"}GHS {Math.abs(r.amount).toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
