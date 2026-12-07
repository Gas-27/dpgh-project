import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import { Loader2, RefreshCw, Send } from "lucide-react";

type Provider = "moolre" | "txtconnect";

type ProviderInfo = {
  selected: Provider;
  active: Provider;
  always_txtconnect_senders: string[];
  txtconnect_configured: boolean;
  moolre_configured: boolean;
};

type Balances = {
  txtconnect_balance?: unknown;
  moolre_balance?: { ok?: boolean; balance?: unknown; error?: string } | null;
};

const invoke = async (body: Record<string, unknown>) => {
  const { data, error } = await supabase.functions.invoke("txtconnect-sms", { body });
  if (error) throw new Error(error.message);
  if (data?.error) throw new Error(String(data.error));
  return data;
};

const formatBalance = (value: unknown): string => {
  if (value === null || value === undefined || value === "") return "-";
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if ("balance" in record) return formatBalance(record.balance);
    return JSON.stringify(value);
  }
  return String(value);
};

export default function SmsProviderCard() {
  const { toast } = useToast();
  const [info, setInfo] = useState<ProviderInfo | null>(null);
  const [choice, setChoice] = useState<Provider>("moolre");
  const [balances, setBalances] = useState<Balances | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = (await invoke({ action: "provider_get" })) as ProviderInfo;
      setInfo(data);
      setChoice(data.selected);
    } catch (error) {
      toast({ title: "Could not load SMS provider", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
    try {
      setBalances((await invoke({ action: "balance" })) as Balances);
    } catch (error) {
      toast({ title: "Could not load SMS balances", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    try {
      const data = await invoke({ action: "provider_set", provider: choice });
      toast({ title: "SMS provider saved", description: data?.note ?? "Provider updated." });
      await load();
    } catch (error) {
      toast({ title: "Could not save provider", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
    setSaving(false);
  };

  const sync = async () => {
    setSyncing(true);
    try {
      const data = await invoke({ action: "moolre_sync_senders" });
      const submitted = Array.isArray(data?.submitted) ? data.submitted.length : 0;
      const updated = typeof data?.updated === "number" ? data.updated : Array.isArray(data?.updated) ? data.updated.length : 0;
      toast({ title: "Sender IDs synced", description: `Submitted ${submitted}, updated ${updated}` });
    } catch (error) {
      toast({ title: "Sync failed", description: error instanceof Error ? error.message : "Try again.", variant: "destructive" });
    }
    setSyncing(false);
  };

  const moolreConfigured = info?.moolre_configured ?? false;
  const moolre = balances?.moolre_balance;
  const alwaysSenders = info?.always_txtconnect_senders?.length ? info.always_txtconnect_senders : ["BUYNOW", "EVENT WAVES", "GAMEHUB"];

  return (
    <Card className="border-border">
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2"><Send className="h-5 w-5 text-primary" /> SMS Provider</CardTitle>
            <CardDescription>Choose which gateway delivers SMS.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <RadioGroup value={choice} onValueChange={(value) => setChoice(value as Provider)} className="gap-3">
          <div className={`flex items-start gap-3 rounded-lg border p-3 ${!moolreConfigured ? "opacity-60" : ""}`}>
            <RadioGroupItem value="moolre" id="provider-moolre" disabled={!moolreConfigured} className="mt-1" />
            <Label htmlFor="provider-moolre" className="flex-1 cursor-pointer space-y-1">
              <span className="block font-semibold">Moolre first (recommended)</span>
              <span className="block text-sm font-normal text-muted-foreground">Sender IDs approved on Moolre send through Moolre; every other sender ID automatically sends through TxtConnect.</span>
              {!moolreConfigured && info && <span className="block text-xs font-normal text-amber-600">Moolre key not set up yet</span>}
            </Label>
          </div>
          <div className="flex items-start gap-3 rounded-lg border p-3">
            <RadioGroupItem value="txtconnect" id="provider-txtconnect" className="mt-1" />
            <Label htmlFor="provider-txtconnect" className="flex-1 cursor-pointer space-y-1">
              <span className="block font-semibold">TxtConnect only</span>
              <span className="block text-sm font-normal text-muted-foreground">Every SMS sends through TxtConnect.</span>
            </Label>
          </div>
        </RadioGroup>

        {info && info.selected === "moolre" && info.active === "txtconnect" && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-700">
            Moolre is selected but not connected yet, so SMS are going through TxtConnect.
          </p>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => void save()} disabled={saving || loading || !info}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
          <Button variant="outline" onClick={() => void sync()} disabled={syncing || !moolreConfigured}>
            {syncing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Sync sender IDs with Moolre
          </Button>
        </div>

        <p className="text-xs text-muted-foreground">Always sent through TxtConnect: {alwaysSenders.join(", ")}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">TxtConnect balance</p>
            <p className="text-lg font-semibold">{loading && !balances ? "..." : formatBalance(balances?.txtconnect_balance)}</p>
          </div>
          <div className="rounded-lg border p-3">
            <p className="text-xs text-muted-foreground">Moolre balance</p>
            {moolre?.ok ? (
              <p className="text-lg font-semibold">{formatBalance(moolre.balance)}</p>
            ) : (
              <p className="text-sm text-muted-foreground">{loading && !balances ? "..." : moolre?.error ?? "-"}</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
