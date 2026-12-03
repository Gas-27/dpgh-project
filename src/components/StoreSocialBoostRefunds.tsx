import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  SOCIAL_BOOST_REFUND_STATUS,
  STORE_REFUND_CUSTOMER_MESSAGE,
  formatGhc,
} from "@/lib/storeRefund";

interface SocialBoostRefundRow {
  order_number: number | string;
  created_at: string;
  service: string | null;
  quantity: number | null;
  refund_amount: number | null;
  store_profit_reversed: number | null;
  paystack_refund_status: string | null;
  refunded_at: string | null;
}

const FIELDS = "order_number,created_at,service,quantity,refund_amount,store_profit_reversed,paystack_refund_status,refunded_at";

async function loadRows(storeId: string): Promise<SocialBoostRefundRow[]> {
  const { data, error } = await (supabase as any)
    .from("social_boost_orders")
    .select(FIELDS)
    .eq("seller_store_id", storeId)
    .eq("refund_destination", "customer_paystack")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) {
    console.log("[v0] Social Boost refunds not readable by this store:", error.message);
    return [];
  }
  return (data ?? []) as SocialBoostRefundRow[];
}

function StatusChip({ status }: { status: string | null }) {
  const config = SOCIAL_BOOST_REFUND_STATUS[String(status || "").toLowerCase()];
  if (!config) return <span className="text-xs text-muted-foreground">—</span>;
  return <Badge className={`text-xs whitespace-nowrap ${config.className}`}>{config.label}</Badge>;
}

function SocialBoostRefundDetails({ row }: { row: SocialBoostRefundRow }) {
  const [open, setOpen] = useState(false);
  const profitReversed = row.store_profit_reversed;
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
              <span className="text-muted-foreground">Order</span>
              <span className="font-medium">#{row.order_number}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Refund status</span>
              <StatusChip status={row.paystack_refund_status} />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Amount refunded to customer</span>
              <span className="font-medium">{formatGhc(row.refund_amount)}</span>
            </div>
            {profitReversed !== null && profitReversed !== undefined && (
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Profit deducted</span>
                <span className="font-medium">{formatGhc(profitReversed)}</span>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Social Boost orders from this store that were refunded straight to the customer through Paystack. */
export function StoreSocialBoostRefunds({ storeId }: { storeId: string | undefined }) {
  const { data: rows = [] } = useQuery({
    queryKey: ["store-social-boost-refunds", storeId],
    queryFn: () => loadRows(storeId as string),
    enabled: Boolean(storeId),
    refetchOnWindowFocus: false,
  });

  if (!storeId || rows.length === 0) return null;

  return (
    <div className="space-y-3">
      <p className="text-sm font-semibold text-muted-foreground">Social Boost refunds</p>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Order</TableHead>
                <TableHead>Service</TableHead>
                <TableHead>Refunded</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Details</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.order_number}>
                  <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                    {row.created_at ? new Date(row.created_at).toLocaleDateString() : "—"}
                  </TableCell>
                  <TableCell className="font-medium">#{row.order_number}</TableCell>
                  <TableCell className="text-sm">
                    {row.service || "Social Boost"}
                    {row.quantity ? ` x${row.quantity}` : ""}
                  </TableCell>
                  <TableCell className="font-medium">{formatGhc(row.refund_amount)}</TableCell>
                  <TableCell>
                    <StatusChip status={row.paystack_refund_status} />
                  </TableCell>
                  <TableCell>
                    <SocialBoostRefundDetails row={row} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
