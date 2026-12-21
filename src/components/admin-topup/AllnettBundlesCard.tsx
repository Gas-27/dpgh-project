import { useCallback, useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

const db = supabase as any;

const NETWORKS = [
  { value: "all", label: "All" },
  { value: "mtn", label: "MTN" },
  { value: "telecel", label: "Telecel" },
  { value: "airteltigo", label: "AirtelTigo" },
];

interface PackageRow {
  id?: string;
  network: string;
  name: string;
  price?: number | string | null;
  synced_at?: string | null;
  raw?: { data_amount?: string | number; validity_days?: number | string } | null;
}

export function AllnettBundlesCard({ refreshKey, onSynced }: { refreshKey: number; onSynced: () => void }) {
  const { toast } = useToast();
  const [network, setNetwork] = useState("all");
  const [rows, setRows] = useState<PackageRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await db.rpc("admin_list_allnett_packages", { p_network: network === "all" ? null : network });
    if (error) {
      toast({ title: "Could not load AllNett bundles", description: error.message, variant: "destructive" });
      setRows([]);
    } else {
      setRows((data ?? []) as PackageRow[]);
    }
    setLoading(false);
  }, [network, toast]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const sync = async () => {
    setSyncing(true);
    const { data, error } = await supabase.functions.invoke("allnett-admin", { body: { action: "sync_packages" } });
    setSyncing(false);
    if (error || !data?.success) {
      toast({
        title: "Could not load AllNett bundles",
        description: error?.message ?? data?.error ?? "Unknown error",
        variant: "destructive",
      });
      return;
    }
    const n = data.by_network ?? {};
    const c = data.catalog ?? {};
    toast({
      title: `Loaded ${data.packages} AllNett bundles (MTN ${n.mtn ?? 0}, Telecel ${n.telecel ?? 0}, AirtelTigo ${n.airteltigo ?? 0})`,
      description: `${c.added ?? 0} new, ${c.updated ?? 0} updated`,
    });
    onSynced();
  };

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle>AllNett bundles</CardTitle>
          <Button onClick={() => void sync()} disabled={syncing}>
            {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
            Load bundles from AllNett
          </Button>
        </div>
        <Select value={network} onValueChange={setNetwork}>
          <SelectTrigger className="w-full sm:w-48" aria-label="Filter by network">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {NETWORKS.map((n) => (
              <SelectItem key={n.value} value={n.value}>
                {n.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No bundles yet. Press &quot;Load bundles from AllNett&quot;.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Network</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Data</TableHead>
                  <TableHead>Price (GHS)</TableHead>
                  <TableHead>Validity</TableHead>
                  <TableHead>Last synced</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r, i) => (
                  <TableRow key={r.id ?? `${r.network}-${r.name}-${i}`}>
                    <TableCell className="uppercase">{r.network}</TableCell>
                    <TableCell>{r.name}</TableCell>
                    <TableCell>{r.raw?.data_amount ?? "-"}</TableCell>
                    <TableCell>{r.price != null ? Number(r.price).toFixed(2) : "-"}</TableCell>
                    <TableCell>{r.raw?.validity_days ? `${r.raw.validity_days} days` : "-"}</TableCell>
                    <TableCell className="whitespace-nowrap">{r.synced_at ? new Date(r.synced_at).toLocaleString() : "-"}</TableCell>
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
