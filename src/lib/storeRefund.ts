type OrderLike = Record<string, any>;

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export const formatGhc = (value: number | null | undefined) => `GH₵ ${Number(value ?? 0).toFixed(2)}`;

export const STORE_REFUND_CUSTOMER_MESSAGE =
  "This money has been sent to the customer directly and any profit made from this order has been deducted from your wallet.";

const NON_PAYSTACK_METHODS = new Set(["wallet", "api_wallet", "free_data_claim", "spin_wheel"]);

/** True only for orders the customer paid for through Paystack (not wallet, API wallet or free claims). */
export function isPaystackPaidOrder(order: OrderLike | null | undefined): boolean {
  if (!order) return false;
  const method = String(order.payment_method || "").toLowerCase();
  if (NON_PAYSTACK_METHODS.has(method)) return false;
  if (String(order.source || "").toLowerCase() === "api") return false;
  if (order.merged_from_user_at) return false;
  return true;
}

/** Amount sent back to the customer: refund_amount, then refunded_amount, then the order amount. */
export function getCustomerRefundAmount(order: OrderLike): number {
  return toNumber(order.refund_amount) ?? toNumber(order.refunded_amount) ?? toNumber(order.amount) ?? 0;
}

/**
 * The store's profit on an order that is now refunded, or null when the page does not have it.
 * Only the store's own sales carry a profit that is taken back; orders resold through a downline are unknown.
 */
export function getRefundedOrderProfit(order: OrderLike, ownStoreOrder: boolean): number | null {
  if (!ownStoreOrder) return null;
  const stored = toNumber(order.profit);
  if (stored !== null && stored !== 0) return Math.abs(stored);
  const base = toNumber(order.base_price);
  const selling = toNumber(order.selling_price);
  if (base !== null && base > 0 && selling !== null && selling > 0) return Math.max(selling - base, 0);
  return null;
}

export const SOCIAL_BOOST_REFUND_STATUS: Record<string, { label: string; className: string }> = {
  queued: { label: "Sending to customer", className: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
  sending: { label: "Sending to customer", className: "bg-blue-500/20 text-blue-400 border-blue-500/30" },
  submitted: { label: "Sent to customer", className: "bg-green-500/20 text-green-400 border-green-500/30" },
  processed: { label: "Sent to customer", className: "bg-green-500/20 text-green-400 border-green-500/30" },
  retry: { label: "Retrying", className: "bg-amber-500/20 text-amber-400 border-amber-500/30" },
  failed: { label: "Needs admin attention", className: "bg-red-500/20 text-red-400 border-red-500/30" },
};
