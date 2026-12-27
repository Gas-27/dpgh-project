import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  MTN_INSTANT_BULK_LIMIT,
  MTN_INSTANT_CHECK_FUNCTION,
  CHECK_UNAVAILABLE_MESSAGE,
  bulkCheckKey,
  canPayAfterCheck,
  canPayBulkAfterCheck,
  instantCheckKey,
  interpretInstantCheck,
  isCheckablePhone,
  type InstantCheckState,
} from "@/lib/mtnInstant";

const IDLE: InstantCheckState = { status: "idle" };

type InvokeResult = { data: unknown; error: unknown };

/** A non-2xx answer still carries the check result in its body, so read it before giving up. */
const readAnswer = async ({ data, error }: InvokeResult) => {
  if (data) return { data: data as Record<string, unknown>, error: null };
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.clone === "function") {
    try {
      const body = await context.clone().json();
      if (body && typeof body === "object" && "can_buy" in body) return { data: body as Record<string, unknown>, error: null };
    } catch {
      // fall through to the generic "could not check" state
    }
  }
  return { data: null, error };
};

export async function requestMtnInstantCheck(phone: string, sizeGb: number | string): Promise<InstantCheckState> {
  const key = instantCheckKey(phone, sizeGb);
  try {
    const result = await supabase.functions.invoke(MTN_INSTANT_CHECK_FUNCTION, { body: { phone, size_gb: Number(sizeGb) } });
    const answer = await readAnswer(result);
    return interpretInstantCheck(key, answer.data, answer.error);
  } catch {
    return { status: "error", key, message: CHECK_UNAVAILABLE_MESSAGE };
  }
}

export interface BulkRecipient {
  phone: string;
  size_gb: number | string;
}

/** Checks a whole list. The function accepts at most 100 numbers, so longer lists are sent in chunks. */
export async function requestMtnInstantBulkCheck(recipients: BulkRecipient[]): Promise<InstantCheckState> {
  const key = bulkCheckKey(recipients);
  try {
    let failed: InstantCheckState | null = null;
    const flagged: string[] = [];
    for (let i = 0; i < recipients.length; i += MTN_INSTANT_BULK_LIMIT) {
      const chunk = recipients.slice(i, i + MTN_INSTANT_BULK_LIMIT);
      const result = await supabase.functions.invoke(MTN_INSTANT_CHECK_FUNCTION, {
        body: { numbers: chunk.map((r) => ({ phone: r.phone, size_gb: Number(r.size_gb) })) },
      });
      const answer = await readAnswer(result);
      const state = interpretInstantCheck(key, answer.data, answer.error);
      if (state.status === "error") return state;
      if (state.status === "blocked") {
        failed = failed ?? state;
        flagged.push(...state.numbers);
      }
    }
    if (failed && failed.status === "blocked") return { ...failed, numbers: flagged };
    return { status: "passed", key };
  } catch {
    return { status: "error", key, message: CHECK_UNAVAILABLE_MESSAGE };
  }
}

/**
 * Checks one number as soon as a full 10-digit number and a package size are present.
 * Answers that arrive for an older number or size are ignored.
 */
export function useMtnInstantCheck(phone: string, sizeGb: number | string | null | undefined, enabled: boolean) {
  const [state, setState] = useState<InstantCheckState>(IDLE);
  const [attempt, setAttempt] = useState(0);
  const latestKey = useRef("");

  useEffect(() => {
    if (!enabled || !isCheckablePhone(phone) || !Number(sizeGb)) {
      latestKey.current = "";
      setState(IDLE);
      return;
    }
    const key = instantCheckKey(phone, sizeGb);
    latestKey.current = key;
    setState({ status: "checking", key });
    requestMtnInstantCheck(phone, Number(sizeGb)).then((next) => {
      if (latestKey.current === key) setState(next);
    });
  }, [phone, sizeGb, enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const canPay = !enabled || canPayAfterCheck(state, phone, sizeGb);
  const checking = enabled && state.status === "checking";
  return { state, canPay, checking, retry };
}

/** Checks a bulk list once it is ready, before the total and payment step. */
export function useMtnInstantBulkCheck(recipients: BulkRecipient[], enabled: boolean) {
  const [state, setState] = useState<InstantCheckState>(IDLE);
  const [attempt, setAttempt] = useState(0);
  const latestKey = useRef("");
  const key = bulkCheckKey(recipients);

  useEffect(() => {
    if (!enabled || recipients.length === 0) {
      latestKey.current = "";
      setState(IDLE);
      return;
    }
    latestKey.current = key;
    setState({ status: "checking", key });
    requestMtnInstantBulkCheck(recipients).then((next) => {
      if (latestKey.current === key) setState(next);
    });
    // The key already encodes every recipient, so the list itself is not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const canPay = !enabled || canPayBulkAfterCheck(state, recipients);
  const checking = enabled && state.status === "checking";
  const flaggedNumbers = state.status === "blocked" ? state.numbers : [];
  return { state, canPay, checking, retry, flaggedNumbers };
}
