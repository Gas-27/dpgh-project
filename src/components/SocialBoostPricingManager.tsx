import { useEffect, useMemo, useState } from "react";
import { Save, Percent, RotateCcw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { groupByPlatform } from "@/lib/socialBoostPlatforms";
import { fetchAllRows } from "@/lib/fetchAllRows";
import { boundsOf, fetchSavedPrices, resetPrices, resolvePricingUserId, saveChangedPrices, validatePrice, type PriceBounds } from "@/lib/socialBoostResellerPricing";

type Service = { service_id: number; service_name: string; category: string; admin_price_per_1000: number; base_price_per_1000?: number; default_price_per_1000: number; max_reseller_price_per_1000: number };

const removedServiceNames = new Set(["facebook custom comments ( female )", "facebook custom comments ( male )"]);
const money = (value: number) => value.toFixed(2);

export default function SocialBoostPricingManager({ ownerId, ownerType }: { ownerId?: string; ownerType?: string }) {
  const { toast } = useToast();
  const [services, setServices] = useState<Service[]>([]);
  const [prices, setPrices] = useState<Record<number, number | "">>({});
  const [stored, setStored] = useState<Record<number, number>>({});
  const [pricingUserId, setPricingUserId] = useState<string | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const [markup, setMarkup] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const boundsById = useMemo(() => Object.fromEntries(services.map((service) => [service.service_id, boundsOf(service)])) as Record<number, PriceBounds>, [services]);
  const effectiveStored = (id: number) => stored[id] ?? boundsById[id]?.defaultPrice;

  useEffect(() => {
    const load = async () => {
      const data = await fetchAllRows<Service>(() => (supabase as any).from("social_boost_service_pricing").select("service_id,service_name,category,admin_price_per_1000,base_price_per_1000,default_price_per_1000,max_reseller_price_per_1000").order("category").order("service_id")).catch(() => [] as Service[]);
      const rows = data.filter((row) => !removedServiceNames.has(String(row.service_name).trim().toLowerCase()));
      setServices(rows);
      const userId = await resolvePricingUserId(ownerId, ownerType);
      setPricingUserId(userId);
      if (!userId || !rows.length) return;
      let saved: Record<number, number> = {};
      try {
        saved = await fetchSavedPrices(userId);
      } catch (error: any) {
        toast({ title: "Could not load your saved prices", description: error?.message ?? "Please refresh and try again.", variant: "destructive" });
      }
      setStored(saved);
      setPrices(Object.fromEntries(rows.map((row) => [row.service_id, saved[row.service_id] ?? boundsOf(row).defaultPrice])));
      setRowErrors({});
    };
    void load();
  }, [ownerId, ownerType, toast]);

  const changedIds = useMemo(() => services.filter((service) => {
    const entered = prices[service.service_id];
    const reference = stored[service.service_id] ?? boundsById[service.service_id]?.defaultPrice;
    return entered === "" || (typeof entered === "number" && Math.abs(entered - (reference ?? 0)) > 0.005);
  }).map((service) => service.service_id), [services, prices, stored, boundsById]);

  const update = (id: number, value: string) => {
    setPrices((current) => ({ ...current, [id]: value.trim() === "" ? "" : Number(value) }));
    setRowErrors((current) => { if (!(id in current)) return current; const { [id]: _removed, ...rest } = current; return rest; });
  };

  const applyMarkup = () => {
    const percent = Number(markup);
    if (!Number.isFinite(percent)) return;
    setPrices(Object.fromEntries(services.map((service) => {
      const bounds = boundsById[service.service_id];
      const raw = Number((bounds.defaultPrice * (1 + percent / 100)).toFixed(2));
      return [service.service_id, Math.min(bounds.max, Math.max(bounds.min, raw))];
    })));
  };

  const resetOne = async (id: number) => {
    if (!pricingUserId) return;
    const bounds = boundsById[id];
    if (stored[id] !== undefined) {
      const { failed } = await resetPrices(pricingUserId, [id]);
      if (failed.length) return toast({ title: "Could not reset price", description: failed[0].error, variant: "destructive" });
      setStored((current) => { const { [id]: _removed, ...rest } = current; return rest; });
    }
    setPrices((current) => ({ ...current, [id]: bounds.defaultPrice }));
    setRowErrors((current) => { const { [id]: _removed, ...rest } = current; return rest; });
    toast({ title: "Price reset to default" });
  };

  const resetAll = async () => {
    if (!pricingUserId) return;
    const savedIds = Object.keys(stored).map(Number);
    setSaving(true);
    const { failed } = await resetPrices(pricingUserId, savedIds);
    setSaving(false);
    const failedIds = new Set(failed.map((item) => item.service_id));
    setStored((current) => Object.fromEntries(Object.entries(current).filter(([id]) => failedIds.has(Number(id)))));
    setPrices(Object.fromEntries(services.map((service) => [service.service_id, failedIds.has(service.service_id) ? (stored[service.service_id] ?? boundsById[service.service_id].defaultPrice) : boundsById[service.service_id].defaultPrice])));
    setRowErrors({});
    toast(failed.length ? { title: "Some prices could not be reset", description: `${failed.length} service(s) failed. Try again.`, variant: "destructive" } : { title: "All prices reset to default" });
  };

  const save = async () => {
    if (!pricingUserId) return toast({ title: "Sign in required", description: "Sign in before saving Social Boost prices.", variant: "destructive" });
    if (!changedIds.length) return toast({ title: "No changes to save" });
    const errors: Record<number, string> = {};
    const entries: { service_id: number; price: number }[] = [];
    for (const service of services) {
      if (!changedIds.includes(service.service_id)) continue;
      const entered = prices[service.service_id];
      const message = validatePrice(entered, boundsById[service.service_id], service.service_name);
      if (message) errors[service.service_id] = message;
      else entries.push({ service_id: service.service_id, price: entered as number });
    }
    setRowErrors(errors);
    const firstError = Object.values(errors)[0];
    if (firstError) {
      const count = Object.keys(errors).length;
      return toast({ title: `${count} price${count === 1 ? "" : "s"} need fixing`, description: firstError, variant: "destructive" });
    }
    setSaving(true);
    const result = await saveChangedPrices(pricingUserId, entries);
    setSaving(false);
    setStored((current) => ({ ...current, ...result.stored }));
    setPrices((current) => ({ ...current, ...result.stored }));
    const failedMessages: Record<number, string> = Object.fromEntries(result.failed.map((item) => [item.service_id, item.error]));
    setRowErrors(failedMessages);
    const savedCount = Object.keys(result.stored).length - result.mismatched.length;
    if (result.failed.length) {
      return toast({ title: `${result.failed.length} price${result.failed.length === 1 ? "" : "s"} not saved`, description: `${savedCount} saved. Press Save again to retry the rest. ${result.failed[0].error}`, variant: "destructive" });
    }
    if (result.mismatched.length) {
      const first = result.mismatched[0];
      return toast({ title: "Some prices were adjusted by the server", description: `Requested GHS ${money(first.requested)} but GHS ${money(first.stored)} is stored. The list now shows the stored values.`, variant: "destructive" });
    }
    toast({ title: "Social Boost prices saved", description: `${savedCount} price${savedCount === 1 ? "" : "s"} updated and confirmed.` });
  };

  const filteredServices = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return services;
    return services.filter((service) => `${service.service_name} ${service.category} ${service.service_id}`.toLowerCase().includes(term));
  }, [search, services]);
  const grouped = useMemo(() => groupByPlatform(filteredServices, (service) => ({ category: service.category, name: service.service_name })), [filteredServices]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Social Boost prices</CardTitle>
        <p className="text-sm text-muted-foreground">Admin defaults are your cost. Add a markup for your storefront, without exceeding the admin maximum.</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input className="sm:max-w-72" placeholder="Search service, category, or ID" value={search} onChange={(event) => setSearch(event.target.value)} />
          <Input className="sm:max-w-40" type="number" placeholder="Markup %" value={markup} onChange={(event) => setMarkup(event.target.value)} />
          <Button type="button" variant="outline" onClick={applyMarkup}><Percent className="mr-2 h-4 w-4" />Apply markup</Button>
          <Button type="button" variant="outline" onClick={resetAll} disabled={saving || Object.keys(stored).length === 0}><RotateCcw className="mr-2 h-4 w-4" />Reset all to default</Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {grouped.length === 0 && <p className="text-sm text-muted-foreground">No services match your search.</p>}
        {grouped.map(([platform, rows]) => (
          <div key={platform}>
            <h3 className="mb-2 border-b pb-1 text-base font-bold">{platform} <span className="text-xs font-normal text-muted-foreground">({rows.length})</span></h3>
            <div className="space-y-2">
              {rows.map((service) => {
                const bounds = boundsById[service.service_id] ?? boundsOf(service);
                const entered = prices[service.service_id];
                const value = typeof entered === "number" && Number.isFinite(entered) ? entered : bounds.defaultPrice;
                const dirty = changedIds.includes(service.service_id);
                const error = rowErrors[service.service_id];
                return (
                  <div key={service.service_id} className="grid gap-3 rounded-xl border p-3 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
                    <div>
                      <p className="font-medium">{service.service_name}</p>
                      <p className="text-xs text-muted-foreground">{service.category} · Base price / 1K</p>
                    </div>
                    <Badge variant="outline" className="h-10 justify-center">GHC {money(bounds.min)}</Badge>
                    <label className="text-xs text-muted-foreground">Your price / 1K{dirty ? " (unsaved)" : ""}
                      <Input className="mt-1" type="number" min={bounds.min} max={Number.isFinite(bounds.max) ? bounds.max : undefined} step="0.01" value={entered ?? bounds.defaultPrice} aria-invalid={Boolean(error)} onChange={(event) => update(service.service_id, event.target.value)} />
                      <span className="mt-1 block text-[11px]">Minimum GHC {money(bounds.min)} · Default GHC {money(bounds.defaultPrice)}{Number.isFinite(bounds.max) ? ` · Maximum GHC ${money(bounds.max)}` : ""}</span>
                      {error && <span className="mt-1 block text-[11px] font-medium text-destructive">{error}</span>}
                    </label>
                    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                      <span>Profit / 1K</span>
                      <strong className="text-base text-emerald-600">GHC {money(value - bounds.min)}</strong>
                      <Button type="button" variant="ghost" size="sm" className="h-7 w-fit px-2 text-xs" disabled={saving || (stored[service.service_id] === undefined && Math.abs(value - bounds.defaultPrice) < 0.005)} onClick={() => resetOne(service.service_id)}>Reset to default</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        <Button onClick={save} disabled={saving || changedIds.length === 0}><Save className="mr-2 h-4 w-4" />{saving ? "Saving..." : changedIds.length ? `Save ${changedIds.length} changed price${changedIds.length === 1 ? "" : "s"}` : "Save Social Boost prices"}</Button>
      </CardContent>
    </Card>
  );
}
