import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

type PollingOptions = {
  /** Poll interval in milliseconds. Defaults to 30s. */
  intervalMs?: number;
  /** Set to false to stop polling (for example, while there is nothing to watch). */
  enabled?: boolean;
};

/**
 * Replaces Supabase `postgres_changes` listeners with react-query polling.
 *
 * The component keeps its own initial load and local state; this hook only re-runs
 * `refresh` on an interval. It uses `refetchIntervalInBackground: false`, so polling
 * pauses while the browser tab is hidden. Components that share a `key` share one timer.
 */
export function usePollingRefresh(
  key: readonly unknown[],
  refresh: () => Promise<unknown> | unknown,
  { intervalMs = 30_000, enabled = true }: PollingOptions = {},
) {
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  });

  return useQuery({
    queryKey: ["polling-refresh", ...key],
    queryFn: async () => {
      await refreshRef.current();
      return Date.now();
    },
    // The component already performs its own first load, so skip the mount fetch.
    initialData: 0,
    staleTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: enabled ? intervalMs : false,
    refetchIntervalInBackground: false,
    retry: false,
    enabled,
  });
}
