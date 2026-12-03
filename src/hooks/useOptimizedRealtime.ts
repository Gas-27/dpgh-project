import { usePollingRefresh } from '@/hooks/usePollingRefresh';

/**
 * Calls `callback` on a fixed interval (default 30s, paused while the tab is hidden).
 * This replaces the previous `postgres_changes` subscriptions, so the table list is
 * only used to decide whether polling is needed at all.
 *
 * @param callback - Function to call on every poll
 * @param intervalMs - Milliseconds between polls (default: 30000)
 * @param tables - Tables the caller cares about; an empty list disables polling
 */
export function useOptimizedRealtime(
  callback: () => void,
  intervalMs: number = 30_000,
  tables: { name: string; filter?: { column: string; value: string } }[] = []
) {
  usePollingRefresh(['optimized', ...tables.map((table) => table.name)], callback, {
    intervalMs,
    enabled: tables.length > 0,
  });
}

/**
 * Hook to optimize database queries by selecting only needed columns
 * Reduces network transfer and parsing time
 */
export function useOptimizedQuery(query: any, columns: string[]) {
  const selectStatement = columns.join(', ');
  return query.select(selectStatement);
}

/**
 * Hook for parallel query execution with proper error handling
 * Executes all queries simultaneously instead of sequentially
 */
export async function executeParallelQueries(queries: Promise<any>[]) {
  try {
    const results = await Promise.all(queries);
    return results;
  } catch (error) {
    console.error('[v0] Parallel query execution error:', error);
    throw error;
  }
}
