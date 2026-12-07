import { useCallback, useEffect, useState } from "react";
import { Loader2, RotateCcw, Send } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface PendingStoreRefund {
  id: string;
  created_at: string | null;
  refund_allocation_at: string | null;
  customer_number: string;
  network: string;
  size_gb: number | string | null;
  amount: number | null;
  refund_allocation_amount: number | null;
  refund_allocation_owner_type: string | null;
  agent_store_id: string | null;
  subagent_store_id: string | null;
  sub_subagent_store_id: string | null;
}

const storeType = (o: PendingStoreRefund) =>
  o.refund_allocation_owner_type ||
  (o.sub_subagent_store_id ? "sub_subagent" : o.subagent_store_id ? "subagent" : o.agent_store_id ? "agent" : "store");

const money = (n: number | null | undefined) => `GH₵${Number(n || 0).toFixed(2)}`;

export function AdminStoreRefundsCard() {
  const { toast } = useToast();
  const [orders, setOrders] = useState<PendingStoreRefund[]>([]);
  const [loading, setLoading] = useState(true);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendingAll, setSendingAll] = useState(false);
  const [confirmOrder, setConfirmOrder] = useState<PendingStoreRefund | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("admin-finish-store-refund", { method: "GET" });
    if (error || (data as any)?.error) {
      toast({ title: "Could not load store refunds", description: error?.message || (data as any)?.error, variant: "destructive" });
      setOrders([]);
    } else {
      setOrders(((data as any)?.orders || []) as PendingStoreRefund[]);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const sendOne = async (order: PendingStoreRefund, quiet = false): Promise<{ ok: boolean; message: string }> => {
    setSendingId(order.id);
    try {
      const { data, error } = await supabase.functions.invoke("admin-finish-store-refund", { body: { order_id: order.id } });
      const failure = (data as any)?.error || error?.message;
      if (failure) {
        if (!quiet) toast({ title: "Refund failed", description: failure, variant: "destructive" });
        return { ok: false, message: failure };
      }
      const message = (data as any)?.message || "Refund sent to the customer.";
      if (!quiet) toast({ title: "Refund sent", description: message });
      return { ok: true, message };
    } catch (e: any) {
      const message = e?.message || "Unexpected error";
      if (!quiet) toast({ title: "Refund failed", description: message, variant: "destructive" });
      return { ok: false, message };
    } finally {
      setSendingId(null);
    }
  };

  const handleSendOne = async () => {
    if (!confirmOrder) return;
    const order = confirmOrder;
    setConfirmOrder(null);
    await sendOne(order);
    await load();
  };

  const handleSendAll = async () => {
    setConfirmAll(false);
    setSendingAll(true);
    let sent = 0;
    let stoppedWith: string | null = null;
    for (const order of orders) {
      const result = await sendOne(order, true);
      if (!result.ok) {
        stoppedWith = result.message;
        break;
      }
      sent++;
    }
    setSendingAll(false);
    toast({
      title: stoppedWith ? "Stopped on an error" : "All refunds sent",
      description: stoppedWith
        ? `${sent} sent, then stopped: ${stoppedWith}`
        : `${sent} refund${sent === 1 ? "" : "s"} sent to customers.`,
      variant: stoppedWith ? "destructive" : "default",
    });
    await load();
  };

  const busy = sendingAll || sendingId !== null;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="flex items-center gap-2 text-base">
          <RotateCcw className="h-4 w-4" />
          Store refunds waiting to reach the customer
          <Badge variant="outline">{orders.length}</Badge>
        </CardTitle>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading || busy}>
            Reload
          </Button>
          <Button size="sm" onClick={() => setConfirmAll(true)} disabled={loading || busy || orders.length === 0}>
            {sendingAll ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Send className="h-4 w-4 mr-1" />}
            Send all
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : orders.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center p-6">No store refunds are waiting.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Approved</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Package</TableHead>
                  <TableHead>Customer paid</TableHead>
                  <TableHead>Approved amount</TableHead>
                  <TableHead>Store</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell className="whitespace-nowrap text-sm">
                      {order.refund_allocation_at ? new Date(order.refund_allocation_at).toLocaleString() : "—"}
                    </TableCell>
                    <TableCell className="font-medium">{order.customer_number}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      <span className="uppercase">{order.network}</span> {order.size_gb}GB
                    </TableCell>
                    <TableCell>{money(order.amount)}</TableCell>
                    <TableCell>{money(order.refund_allocation_amount)}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">{storeType(order).replace(/_/g, " ")}</Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" disabled={busy} onClick={() => setConfirmOrder(order)}>
                        {sendingId === order.id ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : null}
                        Send refund to customer
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <AlertDialog open={!!confirmOrder} onOpenChange={(open) => !open && setConfirmOrder(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send refund to customer?</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmOrder &&
                `Send ${money(confirmOrder.amount)} back to ${confirmOrder.customer_number} through Paystack? The store's profit on this sale will be taken back.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleSendOne()}>Send refund</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmAll} onOpenChange={setConfirmAll}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Send all {orders.length} refunds?</AlertDialogTitle>
            <AlertDialogDescription>
              Refunds are sent one at a time through Paystack and stop at the first error. Each store's profit on its sale will be taken back.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleSendAll()}>Send all</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
