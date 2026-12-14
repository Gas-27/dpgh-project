import { describe, expect, it } from "vitest";
import { canReportChatOrder } from "@/lib/chatOrderStatus";
import { isProcessedOrder } from "@/utils/orderStatus";

describe("processed orders", () => {
  it("detects processed in any status column", () => {
    expect(isProcessedOrder({ status: "processed" })).toBe(true);
    expect(isProcessedOrder({ fulfillment_status: "Processed" })).toBe(true);
    expect(isProcessedOrder({ order_status: " processed " })).toBe(true);
    expect(isProcessedOrder({ status: "delivered" })).toBe(false);
  });

  it("keeps processed orders reportable", () => {
    expect(canReportChatOrder({ status: "processed", can_report: true })).toBe(true);
    expect(canReportChatOrder({ status: "processed", can_report: true, refunded: true })).toBe(false);
  });
});
