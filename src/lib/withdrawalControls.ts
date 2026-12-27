import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

const db = supabase as unknown as SupabaseClient;

export type WithdrawalRole = "agent" | "subagent" | "sub_subagent";

export type RoleControl = {
  paused: boolean;
  message: string;
  min_amount: number;
  /** null means there is no maximum. */
  max_amount: number | null;
};
export type WithdrawalControls = Record<WithdrawalRole, RoleControl>;

/** What the save RPC accepts. A missing min_amount/max_amount keeps the saved value; max_amount: null removes the maximum. */
export type RoleControlPayload = {
  paused: boolean;
  message: string;
  min_amount?: number;
  max_amount?: number | null;
};
export type WithdrawalControlsPayload = Record<WithdrawalRole, RoleControlPayload>;

export type WithdrawalLimits = { min: number; max: number | null };

export const WITHDRAWAL_ROLES: { role: WithdrawalRole; label: string }[] = [
  { role: "agent", label: "Agents" },
  { role: "subagent", label: "Subagents" },
  { role: "sub_subagent", label: "Sub-subagents" },
];

export const DEFAULT_PAUSE_MESSAGE = "Withdrawals are temporarily unavailable. Please try again later.";
export const DEFAULT_MIN_WITHDRAWAL = 20;

export function emptyControls(): WithdrawalControls {
  const empty: RoleControl = { paused: false, message: "", min_amount: DEFAULT_MIN_WITHDRAWAL, max_amount: null };
  return { agent: { ...empty }, subagent: { ...empty }, sub_subagent: { ...empty } };
}

function parseRoleControl(raw: Partial<Record<keyof RoleControl, unknown>> | undefined): RoleControl {
  const min = Number(raw?.min_amount);
  const max = raw?.max_amount === null || raw?.max_amount === undefined ? null : Number(raw.max_amount);
  return {
    paused: Boolean(raw?.paused),
    message: String(raw?.message ?? ""),
    min_amount: Number.isFinite(min) && min > 0 ? min : DEFAULT_MIN_WITHDRAWAL,
    max_amount: max !== null && Number.isFinite(max) ? max : null,
  };
}

function parseControls(data: unknown): WithdrawalControls {
  const raw = (data ?? {}) as Partial<Record<WithdrawalRole, Partial<Record<keyof RoleControl, unknown>>>>;
  const base = emptyControls();
  for (const { role } of WITHDRAWAL_ROLES) base[role] = parseRoleControl(raw[role]);
  return base;
}

function looksLikeControls(data: unknown): boolean {
  return typeof data === "object" && data !== null && WITHDRAWAL_ROLES.some(({ role }) => role in (data as object));
}

export async function fetchWithdrawalControls(): Promise<WithdrawalControls> {
  const { data, error } = await db.rpc("get_withdrawal_controls");
  if (error) throw new Error(error.message);
  return parseControls(data);
}

/** Saves and returns the settings as stored by the server. */
export async function saveWithdrawalControls(controls: WithdrawalControlsPayload): Promise<WithdrawalControls> {
  const { data, error } = await db.rpc("admin_set_withdrawal_controls", { p: controls });
  if (error) throw new Error(error.message);
  return looksLikeControls(data) ? parseControls(data) : fetchWithdrawalControls();
}

/** Returns the admin's message when withdrawals are paused for this role, otherwise null. */
export async function getWithdrawalPauseMessage(role: WithdrawalRole): Promise<string | null> {
  try {
    const controls = await fetchWithdrawalControls();
    const control = controls[role];
    if (!control.paused) return null;
    return control.message.trim() || DEFAULT_PAUSE_MESSAGE;
  } catch {
    // The edge function enforces the pause server-side, so a failed lookup must not block the UI.
    return null;
  }
}

/**
 * Limits for one store type. If they cannot be loaded, fall back to the default minimum with no maximum
 * and let the server decide.
 */
export async function fetchWithdrawalLimits(role: WithdrawalRole): Promise<WithdrawalLimits> {
  try {
    const control = (await fetchWithdrawalControls())[role];
    return { min: control.min_amount, max: control.max_amount };
  } catch {
    return { min: DEFAULT_MIN_WITHDRAWAL, max: null };
  }
}

export function formatGhs(amount: number): string {
  return `GHS ${amount.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function formatLimitsLine(limits: WithdrawalLimits): string {
  const minimum = `Minimum ${formatGhs(limits.min)}`;
  return limits.max === null ? `${minimum} per withdrawal` : `${minimum} · Maximum ${formatGhs(limits.max)} per withdrawal`;
}

/** Returns a message when the amount is outside the limits, otherwise null. */
export function validateWithdrawalAmount(amount: number, limits: WithdrawalLimits): string | null {
  if (!Number.isFinite(amount) || amount <= 0) return "Enter a valid amount.";
  if (amount < limits.min) return `Minimum withdrawal is ${formatGhs(limits.min)}.`;
  if (limits.max !== null && amount > limits.max) return `Maximum withdrawal is ${formatGhs(limits.max)} per withdrawal.`;
  return null;
}
