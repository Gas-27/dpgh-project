import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { invalidateCache } from "@/lib/cachedQuery";

export const MTN_BMI_KEY = "mtn_bmi";
export const MTN_BMI_LABEL = "MTN BMI";
const CHANGE_EVENT = "mtn-bmi-setting-changed";

const normalize = (value?: string | null) => String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");

export const isMtnBmiNetwork = (value?: string | null): boolean => normalize(value) === MTN_BMI_KEY;

type TabControlsJson = Record<string, unknown> | null | undefined;

export const readMtnBmiEnabled = (tabControls: TabControlsJson): boolean => {
  const entry = tabControls?.[MTN_BMI_KEY] as { enabled?: unknown } | undefined;
  return entry?.enabled === true;
};

let cached: { value: boolean; at: number } | null = null;
let inflight: Promise<boolean> | null = null;
const TTL_MS = 30_000;

/** Fresh read of the switch. Missing key or any error means OFF. */
export async function fetchMtnBmiEnabled(force = false): Promise<boolean> {
  if (!force && cached && Date.now() - cached.at < TTL_MS) return cached.value;
  if (!force && inflight) return inflight;
  inflight = (async () => {
    try {
      const { data } = await supabase.from("app_settings").select("tab_controls").eq("id", 1).maybeSingle();
      const value = readMtnBmiEnabled(data?.tab_controls as TabControlsJson);
      cached = { value, at: Date.now() };
      return value;
    } catch {
      return false;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/** Saves the switch by merging into the current tab_controls so no other key is overwritten. */
export async function saveMtnBmiEnabled(enabled: boolean): Promise<{ error: Error | null }> {
  const { data, error: readError } = await supabase.from("app_settings").select("tab_controls").eq("id", 1).maybeSingle();
  if (readError) return { error: new Error(readError.message) };
  const current = (data?.tab_controls as Record<string, unknown> | null) ?? {};
  const tab_controls = { ...current, [MTN_BMI_KEY]: { enabled } };
  const { error } = await supabase.from("app_settings").upsert({ id: 1, tab_controls, updated_at: new Date().toISOString() });
  if (error) return { error: new Error(error.message) };
  invalidateCache("app_settings");
  cached = { value: enabled, at: Date.now() };
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: enabled }));
  return { error: null };
}

/** The one place every network list asks whether MTN BMI may be shown. Defaults to false while loading. */
export function useMtnBmiEnabled(): boolean {
  const [enabled, setEnabled] = useState<boolean>(cached?.value ?? false);
  useEffect(() => {
    let alive = true;
    fetchMtnBmiEnabled().then((value) => alive && setEnabled(value));
    const onChange = (event: Event) => setEnabled(Boolean((event as CustomEvent<boolean>).detail));
    window.addEventListener(CHANGE_EVENT, onChange);
    return () => {
      alive = false;
      window.removeEventListener(CHANGE_EVENT, onChange);
    };
  }, []);
  return enabled;
}

/** Drops MTN BMI rows unless the switch is on. Use on any package or network list. */
export function filterMtnBmi<T extends { network?: string | null }>(items: T[] | null | undefined, enabled: boolean): T[] {
  const list = items ?? [];
  return enabled ? list : list.filter((item) => !isMtnBmiNetwork(item.network));
}

/** Drops the MTN BMI option from a list of `{ key }` network tabs unless the switch is on. */
export function filterMtnBmiTabs<T extends { key: string }>(tabs: readonly T[], enabled: boolean): T[] {
  return enabled ? [...tabs] : tabs.filter((tab) => !isMtnBmiNetwork(tab.key));
}
