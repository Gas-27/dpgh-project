import { supabase } from "@/integrations/supabase/client";
import { BLOCKED_NUMBER_MESSAGE, isBlockedNumberBody } from "@/lib/blockedMessages";

// dataplug-chat uses `blocked: true` for an unrelated "check your SIM first" tool result.
const SKIPPED_FUNCTIONS = new Set(["dataplug-chat"]);

type InvokeResult = { data: any; error: any };

async function readErrorBody(error: any): Promise<unknown> {
  const response = error?.context;
  if (!response || typeof response.clone !== "function") return null;
  try {
    return await response.clone().json();
  } catch {
    return null;
  }
}

async function showBlockedMessage(result: InvokeResult): Promise<InvokeResult> {
  const { data, error } = result;

  if (error) {
    const body = await readErrorBody(error);
    if (!isBlockedNumberBody(body) && !isBlockedNumberBody({ message: error.message })) return result;
    try {
      error.message = BLOCKED_NUMBER_MESSAGE;
      if (body && typeof body === "object" && typeof error.context?.status === "number") {
        error.context = new Response(JSON.stringify({ ...(body as object), error: BLOCKED_NUMBER_MESSAGE }), {
          status: error.context.status,
          headers: { "Content-Type": "application/json" },
        });
      }
    } catch {
      // Keep the original error if it cannot be rewritten.
    }
    return result;
  }

  if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string" && isBlockedNumberBody(data)) {
    return { data: { ...data, error: BLOCKED_NUMBER_MESSAGE }, error };
  }
  return result;
}

/** Makes every blocked-number refusal from an edge function read as the shared blocked message. */
export function installBlockedNumberMessage(): void {
  const client = supabase as any;
  if (client.__blockedMessageInstalled) return;
  const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(client), "functions");
  if (!descriptor?.get) return;
  const readFunctions = descriptor.get;

  Object.defineProperty(client, "functions", {
    configurable: true,
    get() {
      const functions = readFunctions.call(client);
      const invoke = functions.invoke.bind(functions);
      functions.invoke = async (name: string, options?: unknown) => {
        const result = (await invoke(name, options)) as InvokeResult;
        return SKIPPED_FUNCTIONS.has(name) ? result : showBlockedMessage(result);
      };
      return functions;
    },
  });
  client.__blockedMessageInstalled = true;
}
