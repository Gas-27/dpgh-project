type ChatOrderStatusSource = {
  status?: unknown;
  order_status?: unknown;
  fulfillment_status?: unknown;
  network?: unknown;
  refunded_amount?: unknown;
};

const normalize = (value: unknown) => String(value ?? '').trim().toLowerCase();

export function chatOrderStatus(order: ChatOrderStatusSource): string {
  const paymentStatus = normalize(order.status);
  const fulfillmentStatus = normalize(order.fulfillment_status);
  const orderStatus = normalize(order.order_status);
  const network = normalize(order.network).replace(/-/g, '_');

  if ([paymentStatus, fulfillmentStatus, orderStatus].includes('refunded') || Number(order.refunded_amount ?? 0) > 0) return 'refunded';
  if (paymentStatus === 'failed') return 'failed';

  const deliveryStatus = orderStatus || fulfillmentStatus || 'pending';
  if (deliveryStatus === 'delivered') return 'delivered';
  if (deliveryStatus === 'completed') {
    return ['mtn_special', 'mtn_instant', 'telecel_special'].includes(network) ? 'processing' : 'delivered';
  }
  return deliveryStatus;
}

export function isDeliveredChatOrder(order: ChatOrderStatusSource): boolean {
  const deliveryStatus = normalize(order.order_status) || normalize(order.fulfillment_status);
  return deliveryStatus === 'delivered' && chatOrderStatus(order) === 'delivered';
}

export function canReportChatOrder(order: { status: string; refunded?: boolean; can_report?: boolean }): boolean {
  return ['delivered', 'processed'].includes(normalize(order.status)) && !order.refunded && order.can_report === true;
}
