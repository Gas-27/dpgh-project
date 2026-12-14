import { useCallback, useState } from 'react';
import { useMtnBmiEnabled, filterMtnBmi } from '@/lib/mtnBmi';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { usePollingRefresh } from '@/hooks/usePollingRefresh';

export interface DataPackage {
  id: string;
  network: string;
  size_gb: number;
  size_gb_text?: string;
  price: number;
  agent_price?: number;
  api_price?: number;
  active: boolean;
  bundle_id?: string;
}

/**
 * Keeps a list of packages fresh by polling `data_packages` every 30s
 * (paused while the tab is hidden) instead of a Realtime subscription.
 */
export const useRealtimePackages = (initialPackages: DataPackage[] = []) => {
  const bmiEnabled = useMtnBmiEnabled();
  const [packages, setPackages] = useState<DataPackage[]>(initialPackages);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const { data, error: fetchError } = await supabase.from('data_packages').select('*').order('size_gb');
    if (fetchError) {
      setError('Failed to refresh packages');
      return;
    }
    setError(null);
    setPackages((data || []) as DataPackage[]);
  }, []);

  usePollingRefresh(['data-packages', 'all'], refresh, { intervalMs: 30_000 });

  return { packages: filterMtnBmi(packages, bmiEnabled), loading: false, error };
};

/**
 * Hook for fetching packages, refreshed every 30s while the tab is visible.
 */
export const useFetchRealtimePackages = (filters?: {
  network?: string;
  active?: boolean;
}) => {
  const { data, isLoading, error } = useQuery({
    queryKey: ['data-packages', filters?.network ?? null, filters?.active ?? null],
    queryFn: async () => {
      let query = supabase.from('data_packages').select('*').order('size_gb');
      if (filters?.network) query = query.eq('network', filters.network);
      if (filters?.active !== undefined) query = query.eq('active', filters.active);
      const { data: rows, error: fetchError } = await query;
      if (fetchError) throw fetchError;
      return (rows || []) as DataPackage[];
    },
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const bmiEnabled = useMtnBmiEnabled();
  return {
    packages: filterMtnBmi(data, bmiEnabled),
    loading: isLoading,
    error: error ? (error instanceof Error ? error.message : 'Failed to fetch packages') : null,
  };
};
