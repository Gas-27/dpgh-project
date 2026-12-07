import { describe, expect, it } from 'vitest';
import { canReportChatOrder, chatOrderStatus, isDeliveredChatOrder } from '../lib/chatOrderStatus';

describe('chat order report eligibility', () => {
  it.each(['waiting', 'in-queue', 'number verifying', 'number_verifying', 'pending', 'processing', 'failed'])('does not allow %s orders', status => {
    const derived = chatOrderStatus({ order_status: status, fulfillment_status: 'delivered', status: 'paid' });
    expect(derived).toBe(status);
    expect(canReportChatOrder({ status: derived, can_report: true })).toBe(false);
  });

  it('only allows an explicitly delivered order', () => {
    expect(isDeliveredChatOrder({ order_status: 'delivered', status: 'paid' })).toBe(true);
    expect(isDeliveredChatOrder({ fulfillment_status: 'delivered', status: 'paid' })).toBe(true);
    expect(isDeliveredChatOrder({ order_status: 'completed', status: 'paid' })).toBe(false);
    expect(isDeliveredChatOrder({ order_status: 'processing', fulfillment_status: 'delivered' })).toBe(false);
    expect(isDeliveredChatOrder({ order_status: 'delivered', status: 'failed' })).toBe(false);
    expect(canReportChatOrder({ status: 'delivered' })).toBe(false);
    expect(canReportChatOrder({ status: 'delivered', can_report: true })).toBe(true);
  });

  it('does not treat supplier handoff as delivery for special networks', () => {
    expect(chatOrderStatus({ network: 'mtn_special', order_status: 'completed' })).toBe('processing');
    expect(chatOrderStatus({ network: 'telecel_special', order_status: 'processing', fulfillment_status: 'completed' })).toBe('processing');
    expect(chatOrderStatus({ network: 'mtn_special', order_status: 'delivered', fulfillment_status: 'completed' })).toBe('delivered');
  });

  it('blocks refunds and failed payments even with a delivered status', () => {
    expect(chatOrderStatus({ status: 'refunded', order_status: 'delivered' })).toBe('refunded');
    expect(chatOrderStatus({ status: 'failed', order_status: 'delivered' })).toBe('failed');
    expect(canReportChatOrder({ status: 'delivered', refunded: true })).toBe(false);
    expect(canReportChatOrder({ status: 'delivered', can_report: false })).toBe(false);
  });
});
