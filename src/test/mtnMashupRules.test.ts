import { describe, expect, it } from "vitest";
import { isMtnNumber } from "@/lib/phoneUtils";
import { MASHUP_MTN_ONLY_MESSAGE } from "@/lib/networkConfig";
import {
  isMtnNumber as serverIsMtnNumber,
  mashupPhoneError,
  MASHUP_MTN_ONLY_MESSAGE as SERVER_MESSAGE,
} from "../../supabase/functions/_shared/mtnPhone";
import { isProviderSuccess, providerErrorMessage } from "../../supabase/functions/_shared/providerResult";

const VALID = ["0241234567", "0251234567", "0531234567", "0541234567", "0551234567", "0591234567"];
const INVALID = ["0585224272", "0201234567", "0501234567", "0261234567", "0271234567", "0561234567", "0571234567"];

describe("MTN prefix rule (client and server agree)", () => {
  it.each(VALID)("accepts %s", (n) => {
    expect(isMtnNumber(n)).toBe(true);
    expect(serverIsMtnNumber(n)).toBe(true);
    expect(mashupPhoneError("mashup", n)).toBeNull();
  });

  it.each(INVALID)("rejects %s for Mashup", (n) => {
    expect(isMtnNumber(n)).toBe(false);
    expect(serverIsMtnNumber(n)).toBe(false);
    expect(mashupPhoneError("mashup", n)).toBe(SERVER_MESSAGE);
    expect(mashupPhoneError("mtn_mashup", n)).toBe(SERVER_MESSAGE);
  });

  it("accepts +233 and 233 formats", () => {
    for (const n of ["+233241234567", "233241234567", "+233 24 123 4567"]) {
      expect(isMtnNumber(n)).toBe(true);
      expect(serverIsMtnNumber(n)).toBe(true);
    }
    expect(serverIsMtnNumber("+233585224272")).toBe(false);
  });

  it("only restricts Mashup networks and uses the required message", () => {
    expect(mashupPhoneError("telecel", "0201234567")).toBeNull();
    expect(MASHUP_MTN_ONLY_MESSAGE).toBe("Mashup is only available for MTN numbers");
    expect(SERVER_MESSAGE).toBe(MASHUP_MTN_ONLY_MESSAGE);
  });
});

describe("provider response to status mapping", () => {
  it("treats invalid_phone with HTTP 200 as failure", () => {
    const body = { error: "invalid_phone", message: "phone must be a 10-digit MTN number" };
    expect(isProviderSuccess(true, body)).toBe(false);
    expect(providerErrorMessage(body, "")).toContain("MTN number");
  });

  it("treats success:false, failed status and HTTP errors as failure", () => {
    expect(isProviderSuccess(true, { success: false })).toBe(false);
    expect(isProviderSuccess(true, { status: "failed" })).toBe(false);
    expect(isProviderSuccess(false, { success: true })).toBe(false);
  });

  it("treats a normal accepted response as success", () => {
    expect(isProviderSuccess(true, { success: true, reference: "abc" })).toBe(true);
    expect(isProviderSuccess(true, { status: "processing" })).toBe(true);
  });
});
