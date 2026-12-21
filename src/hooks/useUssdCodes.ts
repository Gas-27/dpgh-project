import { useCallback, useEffect, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export const USSD_PAGE_KEYS = [
  { key: "home", label: "Home page" },
  { key: "packages", label: "Packages page" },
  { key: "user_dashboard", label: "User dashboard" },
  { key: "agent_dashboard", label: "Agent dashboard" },
  { key: "subagent_dashboard", label: "Subagent dashboard" },
  { key: "subsubagent_dashboard", label: "Sub-subagent dashboard" },
  { key: "agent_storefront", label: "Agent store front" },
  { key: "subagent_storefront", label: "Subagent store front" },
  { key: "subsubagent_storefront", label: "Sub-subagent store front" },
  { key: "track_order", label: "Track order" },
  { key: "become_agent", label: "Become an agent page" },
  { key: "footer", label: "Footer" },
] as const;

export type UssdPageKey = (typeof USSD_PAGE_KEYS)[number]["key"];

export interface UssdCode {
  id: string;
  code: string;
  label: string | null;
  how_it_works: string | null;
  enabled: boolean;
  is_primary: boolean;
  append_access_code: boolean;
  access_code_display?: AccessCodeDisplay | null;
  show_on: string[] | null;
  sort_order: number;
}

export type AccessCodeDisplay = "inline" | "separate" | "none";

export const USSD_CODES_QUERY_KEY = ["ussd_codes", "enabled"] as const;

/** Falls back to append_access_code when access_code_display is missing. */
export function accessMode(
  code: Pick<UssdCode, "append_access_code" | "access_code_display">,
): AccessCodeDisplay {
  const mode = code.access_code_display;
  if (mode === "inline" || mode === "separate" || mode === "none") return mode;
  return code.append_access_code ? "inline" : "none";
}

/** *800*29# + 123 -> *800*29*123# only in "inline" mode; "separate" and "none" dial the plain code. */
export function dialString(
  code: Pick<UssdCode, "code" | "append_access_code" | "access_code_display">,
  accessCode?: string | number | null,
): string {
  const access = accessCode == null ? "" : String(accessCode).trim();
  if (accessMode(code) !== "inline" || !access || access === "0") return code.code;
  return `${code.code.replace(/#$/, "")}*${access}#`;
}

/** tel: link with the trailing # encoded as %23 */
export function telHref(dial: string): string {
  return `tel:${dial.replace(/#/g, "%23")}`;
}

let realtimeSubscribers = 0;
let realtimeChannel: ReturnType<typeof supabase.channel> | null = null;

function useAllEnabledUssdCodes() {
  const queryClient = useQueryClient();

  useEffect(() => {
    realtimeSubscribers += 1;
    if (!realtimeChannel) {
      realtimeChannel = supabase
        .channel("ussd_codes_changes")
        .on("postgres_changes", { event: "*", schema: "public", table: "ussd_codes" }, () => {
          queryClient.invalidateQueries({ queryKey: USSD_CODES_QUERY_KEY });
        })
        .subscribe();
    }
    return () => {
      realtimeSubscribers -= 1;
      if (realtimeSubscribers === 0 && realtimeChannel) {
        void supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
    };
  }, [queryClient]);

  return useQuery({
    queryKey: USSD_CODES_QUERY_KEY,
    staleTime: 5 * 60 * 1000,
    queryFn: async (): Promise<UssdCode[]> => {
      const { data, error } = await (supabase as any)
        .from("ussd_codes")
        .select("*")
        .eq("enabled", true)
        .order("sort_order", { ascending: true });
      if (error) throw error;
      return (data ?? []) as UssdCode[];
    },
  });
}

export function useUssdCodes(pageKey: UssdPageKey) {
  const { data, isLoading } = useAllEnabledUssdCodes();
  const codes = useMemo(
    () => (data ?? []).filter((c) => c.enabled && (c.show_on ?? []).includes(pageKey)),
    [data, pageKey],
  );
  return { codes, isLoading, dialString };
}

/** The main code (used in SMS, flyers and share text). */
export function usePrimaryUssd() {
  const { data, isLoading } = useAllEnabledUssdCodes();
  const primary = useMemo(() => (data ?? []).find((c) => c.is_primary && c.enabled) ?? null, [data]);
  const dial = useCallback(
    (accessCode?: string | number | null) => (primary ? dialString(primary, accessCode) : ""),
    [primary],
  );
  return { primary, code: primary?.code ?? "", dial, isLoading };
}
