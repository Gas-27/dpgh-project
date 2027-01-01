// Wallet balances are stored with 4 decimals (e.g. 5.4997) but shown with 2.
// Compare whole pesewas so what the customer sees is what is checked.
export const toPesewas = (value: unknown): number => {
  const pesewas = Math.round(Number(value ?? 0) * 100);
  return Number.isFinite(pesewas) ? pesewas : 0;
};

export const walletCovers = (balance: unknown, price: unknown): boolean =>
  toPesewas(balance) >= toPesewas(price);

// One flat shape: the project is not in strict mode, so TypeScript does not narrow a union on `ok`.
export type WalletPurchaseCheck = {
  ok: boolean;
  reason?: "insufficient" | "pending_withdrawal";
  title?: string;
  description?: string;
};

const ghc = (value: unknown) => `GHC ${(toPesewas(value) / 100).toFixed(2)}`;

export function checkWalletPurchase(params: {
  balance: unknown;
  price: unknown;
  pendingWithdrawal?: unknown;
}): WalletPurchaseCheck {
  const balance = toPesewas(params.balance);
  const price = toPesewas(params.price);
  const pending = toPesewas(params.pendingWithdrawal);

  if (balance < price) {
    return {
      ok: false,
      reason: "insufficient",
      title: "Insufficient wallet balance",
      description: `Your wallet balance is ${ghc(params.balance)} and this purchase costs ${ghc(params.price)}. Please add funds to continue.`,
    };
  }

  if (pending > 0 && balance - price < pending) {
    return {
      ok: false,
      reason: "pending_withdrawal",
      title: "Purchase blocked",
      description: `Pending withdrawal of ${ghc(params.pendingWithdrawal)} would leave your wallet balance too low. Wallet balance ${ghc(params.balance)}, price ${ghc(params.price)}.`,
    };
  }

  return { ok: true };
}
