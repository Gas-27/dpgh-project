export type OrderStatusSource = {
  status?: string | null;
  order_status?: string | null;
  fulfillment_status?: string | null;
  network?: string | null;
};

export const PROCESSED_ORDER_MESSAGE =
  "Your order was processed on an alternative portal. Sometimes data gets delivered without an SMS being sent, so please always check your balance to confirm.";

const normalize = (value?: string | null) => String(value || "").trim().toLowerCase().replace(/[\s_]+/g, "-");

/**
 * MTN Special and Telecel Special: fulfillment_status = "completed" only means the
 * order was handed to the supplier, and status = "paid" only means payment cleared.
 * Neither means delivered; the backend moves order_status from the supplier.
 */
export function isSupplierTrackedNetwork(network?: string | null): boolean {
  const value = normalize(network).replace(/-/g, "_");
  return value === "mtn_special" || value === "mtn_instant" || value === "telecel_special";
}

function normalizeSupplierTrackedStatus(order: OrderStatusSource): string {
  const orderStatus = normalize(order.order_status);
  const paymentStatus = normalize(order.status);

  if (orderStatus === "refunded" || paymentStatus === "refunded") return "refunded";
  if (orderStatus === "delivered") return "delivered";
  if (orderStatus === "processed") return "processed";
  if (orderStatus === "failed" || orderStatus === "failure" || orderStatus === "cancelled" || orderStatus === "canceled") return "failed";
  if (paymentStatus === "failed") return "failed";
  if (orderStatus === "processing") return "processing";
  // "placed" (or an empty order_status on a paid order) is received and queued.
  return "pending";
}

export function normalizeOrderStatus(order: OrderStatusSource): string {
  if (isSupplierTrackedNetwork(order.network)) return normalizeSupplierTrackedStatus(order);

  const orderStatus = normalize(order.order_status);
  const fulfillmentStatus = normalize(order.fulfillment_status);
  const paymentStatus = normalize(order.status);
  const validDeliveryStatuses = new Set(["refunded", "failed", "delivered", "completed", "in-queue", "queued", "queue", "processing", "processed", "waiting", "pending", "placed"]);

  // order_status is the canonical status used by Package tracking. Only fall back
  // to fulfillment_status when order_status is absent or unusable, preventing a
  // stale fulfillment value from making dashboards disagree with Package tracking.
  const deliveryStatus = validDeliveryStatuses.has(orderStatus)
    ? orderStatus
    : validDeliveryStatuses.has(fulfillmentStatus)
      ? fulfillmentStatus
      : "";

  if (deliveryStatus === "refunded" || paymentStatus === "refunded") return "refunded";
  if (deliveryStatus === "failed" || paymentStatus === "failed") return "failed";
  if (deliveryStatus === "processed") return "processed";
  if (deliveryStatus === "delivered" || deliveryStatus === "completed") return "delivered";
  if (deliveryStatus === "in-queue" || deliveryStatus === "queued" || deliveryStatus === "queue") return "in-queue";
  if (deliveryStatus === "processing") return "processing";
  if (deliveryStatus === "waiting") return "waiting";
  // An explicit "placed" must never fall through to a later fulfillment value.
  if (deliveryStatus === "pending" || deliveryStatus === "placed") return "pending";
  if (paymentStatus === "paid" || paymentStatus === "processing") return "processing";
  // A completed payment with no usable delivery status is received but waiting
  // for the fulfillment worker; never expose the internal "unknown" value.
  if (paymentStatus === "completed" || paymentStatus === "success") return "in-queue";
  return "pending";
}

/**
 * "processed" is a final, non-retryable state: the order was delivered on an
 * alternative portal. Checks every status column, not only the normalized one.
 */
export function isProcessedOrder(order?: OrderStatusSource | null): boolean {
  if (!order) return false;
  return [order.status, order.order_status, order.fulfillment_status].some((value) => normalize(value) === "processed");
}

export function isOrderDelivered(order?: OrderStatusSource | null): boolean {
  return !!order && normalizeOrderStatus(order) === "delivered";
}

export function orderStatusLabel(order: OrderStatusSource): string {
  const status = normalizeOrderStatus(order);
  if (status === "pending" && isSupplierTrackedNetwork(order.network)) return "Processing";
  return status === "in-queue"
    ? "Number Verifying"
    : status.charAt(0).toUpperCase() + status.slice(1);
}
