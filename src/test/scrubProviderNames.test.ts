import { describe, expect, it } from "vitest";
import { scrubProviderNames } from "@/lib/scrubProviderNames";

describe("scrubProviderNames", () => {
  it("replaces provider names case-insensitively", () => {
    expect(scrubProviderNames("Korba failed, HUBTEL down, tsk error")).toBe(
      "provider failed, provider down, provider error",
    );
  });

  it("replaces every listed provider", () => {
    const text = "maptech dakazina cledanet cleda datahubnet hubnet spendless fastdeals ghdataconnect";
    expect(scrubProviderNames(text)).toBe(Array(9).fill("provider").join(" "));
  });

  it("only matches whole words", () => {
    expect(scrubProviderNames("Hubnetwork and tskin are fine")).toBe("Hubnetwork and tskin are fine");
  });

  it("leaves unrelated text unchanged", () => {
    expect(scrubProviderNames("Insufficient wallet balance")).toBe("Insufficient wallet balance");
  });
});
