import { supabase } from "@/integrations/supabase/client";

export const INVALID_EMAIL_SIGNUP_MESSAGE = "Please check your email address — it looks incorrect.";

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Returns a user-facing message when the email looks wrong, or null when it is fine.
// If the check itself cannot run we let the sign-up continue; the server still validates.
export async function getEmailProblem(email: string): Promise<string | null> {
  // email_problem is not in the generated Supabase types yet.
  const rpc = supabase.rpc as unknown as (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
  const { data, error } = await rpc.call(supabase, "email_problem", { p_email: email.trim() });
  if (error) {
    console.error("email_problem check failed:", error.message);
    return null;
  }
  return typeof data === "string" && data.length > 0 ? data : null;
}

// "Did you mean gmail.com?" -> "gmail.com" (also handles "Did you mean name@gmail.com?").
export function getSuggestedDomain(message: string | null): string | null {
  if (!message || !message.startsWith("Did you mean")) return null;
  const match = message.match(/^Did you mean\s+(\S+?)\s*\?*$/i);
  if (!match) return null;
  const suggestion = match[1];
  return suggestion.includes("@") ? suggestion.split("@").pop() || null : suggestion;
}

export function applySuggestedDomain(email: string, domain: string): string {
  const local = email.trim().split("@")[0];
  return `${local}@${domain}`;
}

export function isInvalidEmailSignupError(message: string | undefined | null): boolean {
  if (!message) return false;
  return message.includes("INVALID_EMAIL") || message.includes("Database error saving new user");
}
