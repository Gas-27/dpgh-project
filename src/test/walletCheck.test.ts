import { describe, expect, it } from "vitest";
import { checkWalletPurchase, toPesewas, walletCovers } from "@/lib/walletCheck";

describe("walletCheck", () => {
  it("converts to whole pesewas", () => {
    expect(toPesewas(5.4997)).toBe(550);
    expect(toPesewas("5.50")).toBe(550);
    expect(toPesewas(null)).toBe(0);
    expect(toPesewas(undefined)).toBe(0);
    expect(toPesewas("abc")).toBe(0);
  });

  it("allows balance 5.4997 for a 5.50 price with no pending withdrawal", () => {
    expect(checkWalletPurchase({ balance: 5.4997, price: 5.5, pendingWithdrawal: 0 })).toEqual({ ok: true });
    expect(walletCovers(5.4997, 5.5)).toBe(true);
  });

  it("blocks balance 5.49 for a 5.50 price as insufficient", () => {
    const result = checkWalletPurchase({ balance: 5.49, price: 5.5, pendingWithdrawal: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("insufficient");
      expect(result.title).toBe("Insufficient wallet balance");
      expect(result.description).toContain("GHC 5.49");
      expect(result.description).toContain("GHC 5.50");
      expect(result.description).toContain("add funds");
      expect(result.description).not.toMatch(/pending withdrawal/i);
    }
    expect(walletCovers(5.49, 5.5)).toBe(false);
  });

  it("blocks 10.00 with price 5.50 and pending 5.00 with the pending withdrawal message", () => {
    const result = checkWalletPurchase({ balance: 10, price: 5.5, pendingWithdrawal: 5 });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe("pending_withdrawal");
      expect(result.description).toContain("Pending withdrawal of GHC 5.00");
    }
  });

  it("never mentions a zero pending withdrawal", () => {
    const result = checkWalletPurchase({ balance: 1, price: 5.5, pendingWithdrawal: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.description).not.toContain("GHC 0.00");
  });

  it("reports insufficient, not pending, when the balance is below the price even with a pending withdrawal", () => {
    const result = checkWalletPurchase({ balance: 3, price: 5.5, pendingWithdrawal: 2 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toBe("insufficient");
  });

  it("allows a purchase that leaves exactly the pending withdrawal", () => {
    expect(checkWalletPurchase({ balance: 10.5, price: 5.5, pendingWithdrawal: 5 })).toEqual({ ok: true });
  });

  it("still blocks a genuine shortfall of 0.01", () => {
    expect(walletCovers(5.49, 5.5)).toBe(false);
    expect(walletCovers(5.494, 5.5)).toBe(false);
    expect(walletCovers(5.495, 5.5)).toBe(true);
  });
});
