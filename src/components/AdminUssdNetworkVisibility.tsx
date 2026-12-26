import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

interface NetworkRow {
  network: string;
  label: string;
  visible: boolean;
  sort_order: number;
}

const db = supabase as any;

const ROW_NOTES: Record<string, string> = {
  mashup: "Not offered on *426*49#.",
};

export function AdminUssdNetworkVisibility() {
  const { toast } = useToast();
  const [rows, setRows] = useState<NetworkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState<string[]>([]);
  const [pendingHide, setPendingHide] = useState<NetworkRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const { data, error } = await db
      .from("ussd_network_visibility")
      .select("network, label, visible, sort_order")
      .order("sort_order", { ascending: true });
    if (error) {
      setLoadError(error.message || "Could not load USSD networks.");
    } else {
      setRows(
        (data ?? []).map((r: any) => ({
          network: r.network,
          label: r.label ?? r.network,
          visible: r.visible !== false,
          sort_order: r.sort_order ?? 0,
        })),
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setVisibleLocal = (network: string, visible: boolean) =>
    setRows((prev) => prev.map((r) => (r.network === network ? { ...r, visible } : r)));

  const save = async (row: NetworkRow, visible: boolean) => {
    const previous = row.visible;
    setSaving((prev) => [...prev, row.network]);
    setVisibleLocal(row.network, visible);
    const { data, error } = await db
      .from("ussd_network_visibility")
      .update({ visible })
      .eq("network", row.network)
      .select("network, visible");
    setSaving((prev) => prev.filter((n) => n !== row.network));
    if (error || !data || data.length === 0) {
      setVisibleLocal(row.network, previous);
      toast({
        title: "Could not update USSD",
        description: error?.message || `${row.label} was not changed. Check that you are signed in as an admin and try again.`,
        variant: "destructive",
      });
      return;
    }
    toast({
      title: visible ? `${row.label} is showing on USSD` : `${row.label} is hidden from USSD`,
      description: visible ? "Callers can buy it by USSD again." : "The site is not affected.",
    });
  };

  const onToggle = (row: NetworkRow, next: boolean) => {
    if (next) {
      void save(row, true);
    } else {
      setPendingHide(row);
    }
  };

  const confirmHide = () => {
    const row = pendingHide;
    setPendingHide(null);
    if (row) void save(row, false);
  };

  const allHidden = rows.length > 0 && rows.every((r) => !r.visible);

  return (
    <Card className="border-border">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Bundles shown on USSD</CardTitle>
        <p className="text-sm text-muted-foreground">
          Turn a bundle off to hide it from every USSD code. It stays on sale on the site.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading bundles...
          </div>
        ) : loadError ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/40 p-3 text-sm">
            <span className="text-destructive">Could not load bundles: {loadError}</span>
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        ) : (
          <>
            {allHidden && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>No data bundles are showing on USSD.</AlertDescription>
              </Alert>
            )}
            <ul className="divide-y divide-border rounded-md border border-border">
              {rows.map((row) => {
                const isSaving = saving.includes(row.network);
                const note = ROW_NOTES[row.network];
                return (
                  <li key={row.network} className="flex items-center justify-between gap-3 p-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{row.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {row.visible ? "Showing" : "Hidden"}
                        {note ? ` · ${note}` : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {isSaving && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden="true" />}
                      <Switch
                        checked={row.visible}
                        disabled={isSaving}
                        onCheckedChange={(next) => onToggle(row, next)}
                        aria-label={`Show ${row.label} on USSD`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </CardContent>

      <AlertDialog open={pendingHide !== null} onOpenChange={(open) => !open && setPendingHide(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hide {pendingHide?.label} from USSD?</AlertDialogTitle>
            <AlertDialogDescription>
              Callers will not be able to buy it by USSD. The site is not affected.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmHide}>Hide from USSD</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
