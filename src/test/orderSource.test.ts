import { describe, expect, it } from "vitest";
import { getOrderSource, isUssdOrder } from "@/lib/orderSource";

describe("USSD order attribution", () => {
  it("recognizes stored USSD payment references for all store levels", () => {
    for (const store of [{}, { subagent_store_id: "sub" }, { sub_subagent_store_id: "subsub" }]) {
      expect(isUssdOrder({ ...store, source: "web", paystack_reference: "USS_123_abc" })).toBe(true);
    }
  });

  it("recognizes an explicit USSD source and does not mislabel other payments", () => {
    expect(isUssdOrder({ source: "ussd" })).toBe(true);
    expect(isUssdOrder({ source: "web", paystack_reference: "PAY_123" })).toBe(false);
    expect(isUssdOrder({ paystack_reference: null })).toBe(false);
  });

  it("keeps the existing hierarchy classification for USSD purchases", () => {
    expect(getOrderSource({ source: "web", paystack_reference: "USS_123_abc" })).toBe("storefront");
    expect(getOrderSource({ subagent_store_id: "sub", paystack_reference: "USS_123_abc" })).toBe("subagent");
    expect(getOrderSource({ sub_subagent_store_id: "subsub", paystack_reference: "USS_123_abc" })).toBe("subsubagent");
  });
});
