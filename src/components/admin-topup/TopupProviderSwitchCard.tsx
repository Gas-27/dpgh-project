import { useCallback, useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { useToast } from "@/hooks/use-toast";

const db = supabase as any;

export type TopupProvider = "korba" | "allnett";

interface TopupProviders {
  airtime_provider: TopupProvider;
  data_provider: TopupProvider;
  fallback_to_korba: boolean;
  updated_at: string | null;
  allnett_bundles: number;
  korba_bundles: number;
}

const PROVIDER_LABEL: Record<TopupProvider, string> = { korba: "Korba", allnett: "AllNett" };

function ProviderSegment({
  value,
  onChange,
  disabled,
  label,
}: {
  value: TopupProvider;
  onChange: (v: TopupProvider) => void;
  disabled: boolean;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-md border bg-muted p-1">
      {(["korba", "allnett"] as const).map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={value === p}
          disabled={disabled}
          onClick={() => onChange(p)}
          className={`min-w-24 rounded px-4 py-1.5 text-sm font-medium transition-colors disabled:opacity-50 ${
            value === p ? "bg-primary text-primary-foreground shadow" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          {PROVIDER_LABEL[p]}
        </button>
      ))}
    </div>
  );
}

export function TopupProviderSwitchCard({ refreshKey, onChanged }: { refreshKey: number; onChanged: () => void }) {
  const { toast } = useToast();
  const [current, setCurrent] = useState<TopupProviders | null>(null);
  const [airtime, setAirtime] = useState<TopupProvider>("korba");
  const [dataProvider, setDataProvider] = useState<TopupProvider>("korba");
  const [fallback, setFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const apply = useCallback((d: TopupProviders) => {
    setCurrent(d);
    setAirtime(d.airtime_provider);
    setDataProvider(d.data_provider);
    setFallback(!!d.fallback_to_korba);
  }, []);

  const load = useCallback(async () => {
    const { data, error } = await db.rpc("admin_get_topup_providers");
    if (error) {
      toast({ title: "Could not load provider settings", description: error.message, variant: "destructive" });
    } else if (data) {
      apply(data as TopupProviders);
    }
    setLoading(false);
  }, [apply, toast]);

  useEffect(() => {
    void load();
  }, [load, refreshKey]);

  const dirty =
    !!current &&
    (airtime !== current.airtime_provider || dataProvider !== current.data_provider || fallback !== !!current.fallback_to_korba);

  const save = async () => {
    if (!current) return;
    setSaving(true);
    const { data, error } = await db.rpc("admin_set_topup_providers", {
      p_airtime: airtime !== current.airtime_provider ? airtime : null,
      p_data: dataProvider !== current.data_provider ? dataProvider : null,
      p_fallback: fallback !== !!current.fallback_to_korba ? fallback : null,
    });
    setSaving(false);
    if (error) {
      toast({ title: "Could not save provider settings", description: error.message, variant: "destructive" });
      return;
    }
    if (data) apply(data as TopupProviders);
    toast({ title: "Provider settings saved" });
    onChanged();
  };

  const onSaveClick = () => {
    if (current && dataProvider !== current.data_provider) {
      setConfirmOpen(true);
    } else {
      void save();
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Provider switch</CardTitle>
        <CardDescription>Choose which provider fulfils airtime and instant data orders.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading...
          </div>
        ) : !current ? (
          <p className="text-sm text-muted-foreground">Provider settings are unavailable.</p>
        ) : (
          <>
            <div className="space-y-2">
              <Label>Airtime provider</Label>
              <p className="text-xs text-muted-foreground">All airtime: site, storefronts, USSD and API users.</p>
              <ProviderSegment value={airtime} onChange={setAirtime} disabled={saving} label="Airtime provider" />
            </div>

            <div className="space-y-2">
              <Label>Instant (normal) data provider</Label>
              <p className="text-xs text-muted-foreground">
                Switching changes which bundle list customers, storefronts, USSD and API users see. Korba shows its
                bundles, AllNett shows AllNett&apos;s bundles.
              </p>
              <ProviderSegment value={dataProvider} onChange={setDataProvider} disabled={saving} label="Instant data provider" />
            </div>

            <div className="flex items-center justify-between gap-4 rounded-md border p-3">
              <Label htmlFor="topup-fallback" className="text-sm font-normal">
                If AllNett can&apos;t take an order, send it to Korba automatically
              </Label>
              <Switch id="topup-fallback" checked={fallback} onCheckedChange={setFallback} disabled={saving} />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 text-sm text-muted-foreground">
                <p>
                  AllNett bundles: {current.allnett_bundles} · Korba bundles: {current.korba_bundles}
                </p>
                <p>Last changed: {current.updated_at ? new Date(current.updated_at).toLocaleString() : "never"}</p>
              </div>
              <Button onClick={onSaveClick} disabled={!dirty || saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save changes
              </Button>
            </div>
          </>
        )}
      </CardContent>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Switch instant data to {PROVIDER_LABEL[dataProvider]}?</AlertDialogTitle>
            <AlertDialogDescription>
              Customers and API users will see the {PROVIDER_LABEL[dataProvider]} bundle list right away. API users must
              reload the bundle list because bundle codes change.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmOpen(false);
                void save();
              }}
            >
              Switch
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
