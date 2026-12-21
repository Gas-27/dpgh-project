import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

const db = supabase as any;

interface OrderRow {
  id?: string;
  created_at: string;
  product?: string | null;
  network?: string | null;
  recipient?: string | null;
  amount?: number | string | null;
  status?: string | null;
  failure_reason?: string | null;
  charged?: number | string | null;
  commission?: number | string | null;
}

function StatusBadge({ status }: { status?: string | null }) {
  const s = (status ?? "").toLowerCase();
  if (s === "delivered") return <Badge className="bg-green-600 text-white hover:bg-green-600">delivered</Badge>;
  if (s === "pending" || s === "sending") return <Badge className="bg-amber-500 text-white hover:bg-amber-500">{s}</Badge>;
  if (s === "failed") return <Badge variant="destructive">failed</Badge>;
  if (s === "fallback") return <Badge variant="secondary">sent to Korba</Badge>;
  return <Badge variant="outline">{status ?? "-"}</Badge>;
}

const money = (v: unknown) => (v === null || v === undefined || v === "" ? "-" : Number(v).toFixed(2));

export function AllnettRecentOrdersCard({ refreshKey }: { refreshKey: number }) {
  const { toast } = useToast();
  const [rows, setRows] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db.rpc("admin_allnett_recent", { p_limit: 100 });
    if (error) {
      toast({ title: "Could not load recent orders", description: error.message, variant: "destructive" });
      setRows([]);
    } else {
      setRows((data ?? []) as OrderRow[]);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle>Recent AllNett orders</CardTitle>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </CardHeader>
      <CardContent>
        {loading && rows.length === 0 ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No AllNett orders yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Network</TableHead>
                  <TableHead>Recipient</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Failure reason</TableHead>
                  <TableHead>Charged</TableHead>
                  <TableHead>Commission</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={r.id ?? `${r.created_at}-${i}`}>
                    <TableCell className="whitespace-nowrap">{new Date(r.created_at).toLocaleString()}</TableCell>
                    <TableCell>{r.product ?? "-"}</TableCell>
                    <TableCell className="uppercase">{r.network ?? "-"}</TableCell>
                    <TableCell>{r.recipient ?? "-"}</TableCell>
                    <TableCell>{money(r.amount)}</TableCell>
                    <TableCell>
                      <StatusBadge status={r.status} />
                    </TableCell>
                    <TableCell className="max-w-56 truncate" title={r.failure_reason ?? undefined}>
                      {r.failure_reason ?? "-"}
                    </TableCell>
                    <TableCell>{money(r.charged)}</TableCell>
                    <TableCell>{money(r.commission)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
