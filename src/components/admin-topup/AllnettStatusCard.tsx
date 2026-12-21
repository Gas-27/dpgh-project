import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, Copy, Loader2, RefreshCw, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";

interface Overview {
  success: boolean;
  error?: string;
  api_key_set: boolean;
  webhook_secret_set: boolean;
  webhook_url: string;
  account?: { status?: number; body?: { company_name?: string; status?: string } | null } | null;
  wallet_balance?: { status?: number; body?: { balance?: number | string; currency?: string } | null } | null;
  last_24h?: Record<string, number>;
}

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      {ok ? <Check className="h-4 w-4 text-green-600" aria-hidden /> : <X className="h-4 w-4 text-destructive" aria-hidden />}
      <span>{label}</span>
      <span className="sr-only">{ok ? "yes" : "no"}</span>
    </div>
  );
}

export function AllnettStatusCard({ refreshKey }: { refreshKey: number }) {
  const { toast } = useToast();
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: res, error } = await supabase.functions.invoke("allnett-admin", { body: { action: "overview" } });
    if (error || !res?.success) {
      toast({
        title: "Could not load AllNett status",
        description: error?.message ?? res?.error ?? "Unknown error",
        variant: "destructive",
      });
      setData(null);
    } else {
      setData(res as Overview);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const copyWebhook = async () => {
    if (!data?.webhook_url) return;
    try {
      await navigator.clipboard.writeText(data.webhook_url);
      toast({ title: "Webhook URL copied" });
    } catch {
      toast({ title: "Could not copy", variant: "destructive" });
    }
  };

  const rawBalance = data?.wallet_balance?.body?.balance;
  const balance = rawBalance === undefined || rawBalance === null ? null : Number(rawBalance);
  const counts = Object.entries(data?.last_24h ?? {});

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle>AllNett status</CardTitle>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && !data ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </div>
        ) : !data ? (
          <p className="text-sm text-muted-foreground">Status is unavailable. Press Refresh to try again.</p>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <Flag ok={data.api_key_set} label="API key connected" />
              <Flag ok={data.webhook_secret_set} label="Webhook secret set" />
            </div>

            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Webhook URL</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-muted px-2 py-1 text-xs">{data.webhook_url}</code>
                <Button variant="outline" size="icon" onClick={() => void copyWebhook()} aria-label="Copy webhook URL">
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div>
                <p className="text-xs text-muted-foreground">AllNett wallet balance</p>
                <p className="text-lg font-semibold">{balance === null || Number.isNaN(balance) ? "Unknown" : `GHS ${balance.toFixed(2)}`}</p>
              </div>
              {balance !== null && balance <= 0 && (
                <Badge variant="destructive" className="gap-1">
                  <AlertTriangle className="h-3 w-3" /> Top up AllNett wallet — orders will go to Korba
                </Badge>
              )}
            </div>

            <div className="text-sm">
              <p className="text-xs text-muted-foreground">Account</p>
              <p>
                {data.account?.body?.company_name ?? "Unknown"}
                {data.account?.body?.status && (
                  <Badge variant="secondary" className="ml-2">
                    {data.account.body.status}
                  </Badge>
                )}
              </p>
            </div>

            <div>
              <p className="mb-1 text-xs text-muted-foreground">Orders in the last 24 hours</p>
              {counts.length === 0 ? (
                <p className="text-sm text-muted-foreground">No orders in the last 24 hours.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {counts.map(([status, count]) => (
                    <Badge key={status} variant="outline">
                      {status}: {count}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
