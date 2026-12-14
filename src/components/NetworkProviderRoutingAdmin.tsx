import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Loader2, RefreshCw, Route, Trash2 } from "lucide-react";

type Flow = "purchase" | "fulfillment";
type RouteRow = { id: string; network_key: string; flow: Flow; provider_key: string; enabled: boolean; updated_at: string };
type SizeRouteRow = { id: string; network_key: string; flow: Flow; size_gb: number; provider_key: string; enabled: boolean; updated_at: string };

const knownNetworks = [
  { key: "mtn", label: "MTN" },
  { key: "mtn_express", label: "MTN Express" },
  { key: "mtn_xpress", label: "MTN Xpress" },
  { key: "telecel", label: "Telecel" },
  { key: "airteltigo", label: "AirtelTigo" },
  { key: "mtn_mashup", label: "MTN Mashup" },
  { key: "mashup", label: "Mashup" },
  { key: "atbigtime", label: "AT BigTime" },
  { key: "mtn_special", label: "MTN Special" },
  { key: "telecel_special", label: "Telecel Special" },
  { key: "mtn_bmi", label: "MTN BMI" },
];

const fallbackRoutes: Record<string, Record<Flow, string>> = {
  mtn: { purchase: "dakazina", fulfillment: "dakazina" },
  mtn_express: { purchase: "ghdataconnect", fulfillment: "ghdataconnect" },
  mtn_xpress: { purchase: "dakazina", fulfillment: "dakazina" },
  telecel: { purchase: "ghdataconnect", fulfillment: "dakazina" },
  airteltigo: { purchase: "ghdataconnect", fulfillment: "dakazina" },
  mtn_mashup: { purchase: "dakazina", fulfillment: "dakazina" },
  mashup: { purchase: "datahubnet", fulfillment: "datahubnet" },
  atbigtime: { purchase: "ghdataconnect", fulfillment: "ghdataconnect" },
  mtn_special: { purchase: "maptech", fulfillment: "maptech" },
  telecel_special: { purchase: "maptech", fulfillment: "maptech" },
  mtn_bmi: { purchase: "realest", fulfillment: "realest" },
};

// Option values must match the keys fulfill-order accepts.
const providerCatalog = [
  { key: "dakazina", label: "Dakazina" },
  { key: "ghdataconnect", label: "GH Data Connect" },
  { key: "bossudata", label: "BossuData" },
  { key: "cledanet", label: "Cledanet" },
  { key: "spendless", label: "Spendless" },
  { key: "orisjay", label: "Orisjay" },
  { key: "datahubnet", label: "Datahubnet" },
  { key: "fastdealgh", label: "FastDealGH (data)" },
  { key: "fastdealsgh_mashup", label: "FastDeals MashUp" },
  { key: "bundlezonegh", label: "Bundle Zone" },
  { key: "datamart", label: "Datamart" },
  { key: "datamart_mashup", label: "Datamart MashUp" },
  { key: "datahubgh", label: "DataHubGH" },
  { key: "refer2bundle", label: "Refer2Bundle" },
  { key: "hubnet", label: "Hubnet" },
  { key: "maptech", label: "Maptech" },
  { key: "tsk", label: "TSK Connect" },
  { key: "realest", label: "Realest Plug" },
];

const providersByNetwork: Record<string, string[]> = {
  mtn: ["dakazina", "ghdataconnect", "bossudata", "cledanet", "spendless", "orisjay", "fastdealgh", "bundlezonegh", "datamart", "datahubgh", "refer2bundle", "hubnet", "tsk"],
  mtn_express: ["dakazina", "ghdataconnect", "orisjay", "fastdealgh", "bundlezonegh", "tsk"],
  mtn_xpress: ["dakazina", "orisjay", "datahubgh"],
  telecel: ["ghdataconnect", "bossudata", "cledanet", "spendless", "orisjay", "fastdealgh", "bundlezonegh", "datamart", "datahubgh", "refer2bundle", "hubnet", "maptech", "tsk", "dakazina"],
  airteltigo: ["ghdataconnect", "bossudata", "cledanet", "spendless", "orisjay", "fastdealgh", "bundlezonegh", "datamart", "datahubgh", "refer2bundle", "hubnet", "maptech", "tsk"],
  atbigtime: ["ghdataconnect", "cledanet", "orisjay", "fastdealgh", "datamart", "datahubgh", "hubnet"],
  mtn_mashup: ["dakazina"],
  mashup: ["fastdealsgh_mashup", "datamart_mashup", "datahubnet"],
  mtn_special: ["maptech"],
  telecel_special: ["maptech"],
  mtn_bmi: ["realest"],
};

const labelFor = (providerKey: string) => providerCatalog.find((p) => p.key === providerKey)?.label;

// Supported providers for a network, plus the saved value if it is not among them so it is never shown blank.
function providerOptions(networkKey: string, selected?: string) {
  const supported = providersByNetwork[networkKey];
  const options = (supported ? supported : providerCatalog.map((p) => p.key)).map((key) => ({ key, label: labelFor(key) ?? key }));
  if (selected && !options.some((o) => o.key === selected)) {
    const known = labelFor(selected);
    options.push({ key: selected, label: known ? `${known} (not supported here)` : `${selected} (unknown)` });
  }
  return options;
}

type ApplyTo = "api" | "site" | "both";
type ApiFirstRow = { network_key: string; primary_provider_key: string; fallback_provider_key: string | null; enabled: boolean; apply_to: ApplyTo };

const tskFirstNetworks = [
  { key: "mtn", label: "MTN", defaultFallback: "dakazina" as string | null },
  { key: "mtn_express", label: "MTN Express", defaultFallback: "dakazina" as string | null },
  { key: "telecel", label: "Telecel", defaultFallback: null as string | null },
];
const applyToOptions: { value: ApplyTo; label: string }[] = [
  { value: "api", label: "API orders only" },
  { value: "site", label: "Site orders only" },
  { value: "both", label: "API + site orders" },
];
const NORMAL_ROUTE = "__normal__";

function TskFirstCard() {
  const { toast } = useToast();
  const [rows, setRows] = useState<Record<string, ApiFirstRow>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("network_api_first_routes").select("*");
    if (error) toast({ title: "Could not load TSK first settings", description: error.message, variant: "destructive" });
    else setRows(Object.fromEntries(((data ?? []) as ApiFirstRow[]).map((r) => [r.network_key, r])));
    setLoading(false);
  };

  useEffect(() => { void load(); }, []);

  const rowFor = (network: (typeof tskFirstNetworks)[number]): ApiFirstRow =>
    rows[network.key] ?? { network_key: network.key, primary_provider_key: "tsk", fallback_provider_key: network.defaultFallback, enabled: false, apply_to: "api" };

  const save = async (network: (typeof tskFirstNetworks)[number], patch: Partial<Pick<ApiFirstRow, "enabled" | "fallback_provider_key" | "apply_to">>) => {
    const current = rowFor(network);
    const next = { ...current, ...patch };
    setSaving(network.key);
    const { data, error } = await supabase.rpc("admin_set_api_first_route", {
      p_network_key: network.key,
      p_enabled: next.enabled,
      p_primary_provider_key: "tsk",
      p_fallback_provider_key: next.fallback_provider_key,
      p_apply_to: next.apply_to,
    });
    if (error) {
      toast({ title: `${network.label} not saved`, description: error.message, variant: "destructive" });
    } else {
      const saved = (Array.isArray(data) ? data[0] : data) as ApiFirstRow | null;
      if (saved) setRows((r) => ({ ...r, [network.key]: saved }));
      else await load();
      toast({ title: `${network.label} saved`, description: next.enabled ? "TSK first is on." : "TSK first is off." });
    }
    setSaving(null);
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2"><Route className="size-5" /> TSK first</CardTitle>
          <CardDescription>Send orders to TSK Connect first. If TSK rejects an order (e.g. number not verified), it is sent to the fallback provider automatically — the customer is never refunded for a TSK rejection.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw data-icon="inline-start" /> Refresh</Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? <div className="flex items-center gap-2 py-6 text-muted-foreground"><Loader2 className="animate-spin" /> Loading...</div> : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50"><tr>
                <th className="p-3 text-left font-medium">Network</th>
                <th className="p-3 text-left font-medium">Enabled</th>
                <th className="p-3 text-left font-medium">Primary</th>
                <th className="p-3 text-left font-medium">Applies to</th>
                <th className="p-3 text-left font-medium">Fallback provider</th>
              </tr></thead>
              <tbody>
                {tskFirstNetworks.map((network) => {
                  const row = rowFor(network);
                  const busy = saving === network.key;
                  const fallbackOptions = providerOptions(network.key, row.fallback_provider_key ?? undefined).filter((o) => o.key !== "tsk");
                  return <tr key={network.key} className="border-t">
                    <td className="p-3 font-medium">{network.label}</td>
                    <td className="p-3"><div className="flex items-center gap-2">
                      <Switch checked={row.enabled} onCheckedChange={(checked) => void save(network, { enabled: checked })} disabled={busy} aria-label={`${network.label} TSK first enabled`} />
                      {busy && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                    </div></td>
                    <td className="p-3">TSK Connect</td>
                    <td className="p-3">
                      <Select value={row.apply_to} onValueChange={(value) => void save(network, { apply_to: value as ApplyTo })} disabled={busy}>
                        <SelectTrigger className="min-w-44" aria-label={`${network.label} applies to`}><SelectValue /></SelectTrigger>
                        <SelectContent>{applyToOptions.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                      </Select>
                    </td>
                    <td className="p-3">
                      <Select value={row.fallback_provider_key ?? NORMAL_ROUTE} onValueChange={(value) => void save(network, { fallback_provider_key: value === NORMAL_ROUTE ? null : value })} disabled={busy}>
                        <SelectTrigger className="min-w-48" aria-label={`${network.label} fallback provider`}><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NORMAL_ROUTE}>Normal route for this network</SelectItem>
                          {fallbackOptions.map((o) => <SelectItem key={o.key} value={o.key}>{o.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs text-muted-foreground">Site orders cover site, wallet, Paystack and USSD orders. TSK only takes these sizes — other sizes go straight to the fallback: MTN/MTN Express 1,2,3,4,5,6,7,8,10,12,15,20,25,30,40,50,100GB; Telecel 10,15,20,25,30,40,50,100GB.</p>
      </CardContent>
    </Card>
  );
}

export default function NetworkProviderRoutingAdmin() {
  const { toast } = useToast();
  const [routes, setRoutes] = useState<RouteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [sizeRoutes, setSizeRoutes] = useState<SizeRouteRow[]>([]);
  const [sizeLoading, setSizeLoading] = useState(true);
  const [sizeSaving, setSizeSaving] = useState<string | null>(null);
  const [newSizeNetwork, setNewSizeNetwork] = useState(knownNetworks[0].key);
  const [newSizeFlow, setNewSizeFlow] = useState<Flow>("purchase");
  const [newSizeGb, setNewSizeGb] = useState("");
  const [newSizeProvider, setNewSizeProvider] = useState(providersByNetwork[knownNetworks[0].key][0]);

  const networks = useMemo(() => {
    const extra = Array.from(new Set([...routes, ...sizeRoutes].map((r) => r.network_key)))
      .filter((key) => !knownNetworks.some((n) => n.key === key))
      .map((key) => ({ key, label: key }));
    return [...knownNetworks, ...extra];
  }, [routes, sizeRoutes]);

  const networkLabel = (key: string) => networks.find((n) => n.key === key)?.label ?? key;

  const loadRoutes = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("network_provider_routes").select("id,network_key,flow,provider_key,enabled,updated_at").order("network_key").order("flow");
    if (error) toast({ title: "Could not load routing", description: error.message, variant: "destructive" });
    else setRoutes((data ?? []) as RouteRow[]);
    setLoading(false);
  };

  const loadSizeRoutes = async () => {
    setSizeLoading(true);
    const { data, error } = await supabase.from("network_provider_size_routes").select("id,network_key,flow,size_gb,provider_key,enabled,updated_at").order("network_key").order("flow").order("size_gb");
    if (error) toast({ title: "Could not load size overrides", description: error.message, variant: "destructive" });
    else setSizeRoutes((data ?? []) as SizeRouteRow[]);
    setSizeLoading(false);
  };

  useEffect(() => { void loadRoutes(); void loadSizeRoutes(); }, []);

  const changeSizeNetwork = (networkKey: string) => {
    setNewSizeNetwork(networkKey);
    const options = providerOptions(networkKey);
    if (!options.some((o) => o.key === newSizeProvider)) setNewSizeProvider(options[0]?.key ?? "");
  };

  const addSizeRoute = async () => {
    const sizeGb = Number(newSizeGb);
    if (!newSizeGb || Number.isNaN(sizeGb) || sizeGb <= 0) { toast({ title: "Enter a valid size in GB", variant: "destructive" }); return; }
    if (!newSizeProvider) { toast({ title: "Choose a provider", variant: "destructive" }); return; }
    setSizeSaving("new");
    const { data, error } = await supabase.rpc("admin_upsert_network_provider_size_route", { p_network_key: newSizeNetwork, p_flow: newSizeFlow, p_size_gb: sizeGb, p_provider_key: newSizeProvider, p_enabled: true });
    if (error) toast({ title: "Override not saved", description: error.message, variant: "destructive" });
    else {
      const saved = data as SizeRouteRow | null;
      if (saved) setSizeRoutes((current) => [...current.filter((item) => !(item.network_key === saved.network_key && item.flow === saved.flow && item.size_gb === saved.size_gb)), saved]);
      await loadSizeRoutes();
      setNewSizeGb("");
      toast({ title: "Override saved", description: `${networkLabel(newSizeNetwork)} ${newSizeFlow} at ${sizeGb}GB now uses ${labelFor(newSizeProvider) ?? newSizeProvider}.` });
    }
    setSizeSaving(null);
  };

  const updateSizeRoute = async (row: SizeRouteRow, patch: Partial<Pick<SizeRouteRow, "provider_key" | "enabled">>) => {
    setSizeSaving(row.id);
    const { error } = await supabase.rpc("admin_upsert_network_provider_size_route", { p_network_key: row.network_key, p_flow: row.flow, p_size_gb: row.size_gb, p_provider_key: patch.provider_key ?? row.provider_key, p_enabled: patch.enabled ?? row.enabled });
    if (error) toast({ title: "Override not updated", description: error.message, variant: "destructive" });
    else {
      const { data: fresh } = await supabase.from("network_provider_size_routes").select("id,network_key,flow,size_gb,provider_key,enabled,updated_at").eq("network_key", row.network_key).eq("flow", row.flow).eq("size_gb", row.size_gb).maybeSingle();
      if (fresh) setSizeRoutes((current) => current.map((item) => item.id === row.id ? (fresh as SizeRouteRow) : item));
      toast({ title: "Override updated" });
    }
    setSizeSaving(null);
  };

  const deleteSizeRoute = async (row: SizeRouteRow) => {
    setSizeSaving(row.id);
    const { error } = await supabase.rpc("admin_delete_network_provider_size_route", { p_id: row.id });
    if (error) toast({ title: "Could not delete override", description: error.message, variant: "destructive" });
    else { setSizeRoutes((current) => current.filter((item) => item.id !== row.id)); toast({ title: "Override deleted" }); }
    setSizeSaving(null);
  };

  const updateRoute = async (row: RouteRow, patch: Partial<Pick<RouteRow, "provider_key" | "enabled">>) => {
    const providerKey = patch.provider_key ?? row.provider_key;
    const enabled = patch.enabled ?? row.enabled;
    const key = `${row.network_key}-${row.flow}`;
    setSaving(key);
    const { error } = await supabase.rpc("admin_upsert_network_provider_route", { p_network_key: row.network_key, p_flow: row.flow, p_provider_key: providerKey, p_enabled: enabled });
    if (error) {
      toast({ title: "Route not saved", description: error.message, variant: "destructive" });
    } else {
      // Re-read the row so the UI shows what the database really holds.
      const { data: fresh, error: readError } = await supabase.from("network_provider_routes").select("id,network_key,flow,provider_key,enabled,updated_at").eq("network_key", row.network_key).eq("flow", row.flow).maybeSingle();
      if (readError || !fresh) {
        toast({ title: "Saved, but could not confirm", description: readError?.message ?? "Row not found after save.", variant: "destructive" });
        await loadRoutes();
      } else {
        const saved = fresh as RouteRow;
        setRoutes((current) => current.some((item) => item.network_key === saved.network_key && item.flow === saved.flow)
          ? current.map((item) => item.network_key === saved.network_key && item.flow === saved.flow ? saved : item)
          : [...current, saved]);
        toast({ title: "Route saved", description: `${networkLabel(row.network_key)} ${row.flow} now uses ${labelFor(saved.provider_key) ?? saved.provider_key}${saved.enabled ? "" : " (disabled)"}.` });
      }
    }
    setSaving(null);
  };

  const routeFor = (networkKey: string, flow: Flow): RouteRow => {
    const existing = routes.find((row) => row.network_key === networkKey && row.flow === flow);
    return existing ?? {
      id: `fallback-${networkKey}-${flow}`,
      network_key: networkKey,
      flow,
      provider_key: fallbackRoutes[networkKey]?.[flow] ?? providersByNetwork[networkKey]?.[0] ?? providerCatalog[0].key,
      enabled: true,
      updated_at: "",
    };
  };

  return (
    <>
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2"><Route className="size-5" /> Network provider routing</CardTitle>
          <CardDescription>Choose the provider independently for every network in purchase and fulfillment flows. Changes apply to new requests.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadRoutes()} disabled={loading}><RefreshCw data-icon="inline-start" /> Refresh</Button>
      </CardHeader>
      <CardContent>
        {loading ? <div className="flex items-center gap-2 py-8 text-muted-foreground"><Loader2 className="animate-spin" /> Loading routes...</div> : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50"><tr><th className="p-3 text-left font-medium">Network</th><th className="p-3 text-left font-medium">Purchase provider</th><th className="p-3 text-left font-medium">Fulfillment provider</th></tr></thead>
              <tbody>
                {networks.map((network) => <tr key={network.key} className="border-t">
                  <td className="p-3 font-medium">{network.label}</td>
                  {(["purchase", "fulfillment"] as Flow[]).map((flow) => {
                    const row = routeFor(network.key, flow);
                    const key = `${network.key}-${flow}`;
                    return <td className="p-3" key={flow}><div className="flex min-w-52 items-center gap-2">
                      <Select value={row.provider_key} onValueChange={(value) => void updateRoute(row, { provider_key: value })} disabled={saving === key}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>{providerOptions(network.key, row.provider_key).map((provider) => <SelectItem key={provider.key} value={provider.key}>{provider.label}</SelectItem>)}</SelectContent>
                      </Select>
                      <Switch checked={row.enabled} onCheckedChange={(checked) => void updateRoute(row, { enabled: checked })} disabled={saving === key} aria-label={`${network.label} ${flow} enabled`} />
                      {saving === key && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                    </div></td>;
                  })}
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>

    <TskFirstCard />

    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-4">
        <div>
          <CardTitle className="flex items-center gap-2"><Route className="size-5" /> Size-specific overrides</CardTitle>
          <CardDescription>Route one exact data size (e.g. 5GB on MTN) to a different provider while everything else keeps using the default routing above.</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadSizeRoutes()} disabled={sizeLoading}><RefreshCw data-icon="inline-start" /> Refresh</Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-2 rounded-lg border p-3">
          <div className="min-w-40">
            <Select value={newSizeNetwork} onValueChange={changeSizeNetwork}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{networks.map((network) => <SelectItem key={network.key} value={network.key}>{network.label}</SelectItem>)}</SelectContent></Select>
          </div>
          <div className="min-w-32">
            <Select value={newSizeFlow} onValueChange={(value) => setNewSizeFlow(value as Flow)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="purchase">Purchase</SelectItem><SelectItem value="fulfillment">Fulfillment</SelectItem></SelectContent></Select>
          </div>
          <Input className="w-28" type="number" min="0" step="0.1" placeholder="Size (GB)" value={newSizeGb} onChange={(e) => setNewSizeGb(e.target.value)} />
          <div className="min-w-44">
            <Select value={newSizeProvider} onValueChange={setNewSizeProvider}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{providerOptions(newSizeNetwork, newSizeProvider).map((provider) => <SelectItem key={provider.key} value={provider.key}>{provider.label}</SelectItem>)}</SelectContent></Select>
          </div>
          <Button size="sm" onClick={() => void addSizeRoute()} disabled={sizeSaving === "new"}>{sizeSaving === "new" ? <Loader2 className="size-4 animate-spin" /> : "Add override"}</Button>
        </div>
        {sizeLoading ? <div className="flex items-center gap-2 py-6 text-muted-foreground"><Loader2 className="animate-spin" /> Loading overrides...</div> : sizeRoutes.length === 0 ? <p className="py-4 text-sm text-muted-foreground">No size-specific overrides yet. Everything uses the default network routing above.</p> : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50"><tr><th className="p-3 text-left font-medium">Network</th><th className="p-3 text-left font-medium">Flow</th><th className="p-3 text-left font-medium">Size (GB)</th><th className="p-3 text-left font-medium">Provider</th><th className="p-3 text-left font-medium">Enabled</th><th className="p-3 text-left font-medium"></th></tr></thead>
              <tbody>
                {sizeRoutes.map((row) => <tr key={row.id} className="border-t">
                  <td className="p-3 font-medium">{networkLabel(row.network_key)}</td>
                  <td className="p-3 capitalize">{row.flow}</td>
                  <td className="p-3">{row.size_gb}</td>
                  <td className="p-3">
                    <Select value={row.provider_key} onValueChange={(value) => void updateSizeRoute(row, { provider_key: value })} disabled={sizeSaving === row.id}>
                      <SelectTrigger className="min-w-44"><SelectValue /></SelectTrigger>
                      <SelectContent>{providerOptions(row.network_key, row.provider_key).map((provider) => <SelectItem key={provider.key} value={provider.key}>{provider.label}</SelectItem>)}</SelectContent>
                    </Select>
                  </td>
                  <td className="p-3"><Switch checked={row.enabled} onCheckedChange={(checked) => void updateSizeRoute(row, { enabled: checked })} disabled={sizeSaving === row.id} aria-label={`${row.network_key} ${row.flow} ${row.size_gb}GB enabled`} /></td>
                  <td className="p-3"><Button variant="ghost" size="sm" onClick={() => void deleteSizeRoute(row)} disabled={sizeSaving === row.id} aria-label="Delete override"><Trash2 className="size-4" /></Button></td>
                </tr>)}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
    </>
  );
}
