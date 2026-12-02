type OrderLike = Record<string, any>;

interface OrderProfitOptions {
  profitFields?: string[];
  baseFields?: string[];
  firstNonNull?: boolean;
}

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function isRefundedOrder(order: OrderLike): boolean {
  return (
    order.refunded === true ||
    String(order.status || "").toLowerCase() === "refunded" ||
    String(order.fulfillment_status || "").toLowerCase() === "refunded" ||
    String(order.order_status || "").toLowerCase() === "refunded"
  );
}

/**
 * Per-order profit used by every dashboard total, so totals match the orders table.
 * Uses the stored profit when it is non-zero; otherwise selling price minus the stored base cost.
 * With no stored base cost the profit is 0 (never the whole sale price), and refunded,
 * merged and free-claim orders always count 0.
 */
export function getOrderProfit(order: OrderLike | null | undefined, options: OrderProfitOptions = {}): number {
  if (!order) return 0;
  if (isRefundedOrder(order)) return 0;
  if (order.merged_from_user_at) return 0;
  if (String(order.payment_method || "").toLowerCase() === "free_data_claim") return 0;

  const profitFields = options.profitFields ?? ["profit"];
  const baseFields = options.baseFields ?? ["base_price"];

  for (const field of profitFields) {
    const stored = toNumber(order[field]);
    if (stored === null) continue;
    if (stored !== 0) return stored;
    if (options.firstNonNull) break;
  }

  let baseCost = 0;
  for (const field of baseFields) {
    const candidate = toNumber(order[field]);
    if (candidate !== null && candidate > 0) {
      baseCost = candidate;
      break;
    }
  }
  if (baseCost <= 0) return 0;

  const sellingPrice = toNumber(order.selling_price);
  const sale = sellingPrice !== null && sellingPrice > 0 ? sellingPrice : Number(order.amount ?? 0);
  return sale - baseCost;
}
