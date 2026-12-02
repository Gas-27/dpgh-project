import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  STORE_REFUND_CUSTOMER_MESSAGE,
  formatGhc,
  getCustomerRefundAmount,
  getRefundedOrderProfit,
  isPaystackPaidOrder,
} from "@/lib/storeRefund";

interface StoreRefundOrderDetailsProps {
  order: Record<string, any>;
  /** True when the order was sold by this store itself, so its profit is known to be this store's. */
  ownStoreOrder: boolean;
}

/**
 * "Details" button for a refunded data order. Only Paystack-paid orders open the
 * customer-refund details; wallet-paid orders keep their existing refund text.
 */
export function StoreRefundOrderDetails({ order, ownStoreOrder }: StoreRefundOrderDetailsProps) {
  const [open, setOpen] = useState(false);
  if (!isPaystackPaidOrder(order)) return <span className="text-xs text-muted-foreground">—</span>;

  const refunded = getCustomerRefundAmount(order);
  const profitDeducted = getRefundedOrderProfit(order, ownStoreOrder);

  return (
    <>
      <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
        Details
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Refund details</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <p className="text-sm text-foreground/90">{STORE_REFUND_CUSTOMER_MESSAGE}</p>
            <div className="flex items-center justify-between border-t border-border pt-3">
              <span className="text-muted-foreground">Phone</span>
              <span className="font-medium">{order.customer_number || "—"}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Amount refunded to customer</span>
              <span className="font-medium">{formatGhc(refunded)}</span>
            </div>
            {profitDeducted !== null && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Profit deducted</span>
                <span className="font-medium">{formatGhc(profitDeducted)}</span>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
