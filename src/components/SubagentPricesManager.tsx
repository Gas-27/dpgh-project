import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table";
import { Percent, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { isSpecialOfferListed } from "@/lib/mtnInstant";
import { getNetworkLabel, getPackageDisplayName, isSpecialNetwork, getLockedDownstreamMarkups, roundMoney, getLockedPriceMessage, getLockedProfitDescription, isLockedPricingNetwork } from "@/lib/networkConfig";
import { useMtnBmiEnabled, isMtnBmiNetwork } from "@/lib/mtnBmi";

interface SubagentPricesManagerProps {
  agentStoreId: string;
  packages: any[];
  agentPrices?: Record<string, number>;
  onPricesSaved?: () => void;
}

export default function SubagentPricesManager({ agentStoreId, packages, agentPrices, onPricesSaved }: SubagentPricesManagerProps) {
  const bmiEnabled = useMtnBmiEnabled();
  const [networkFilter, setNetworkFilter] = useState("mtn");
  const [markupPercent, setMarkupPercent] = useState("");
  const [editedPrices, setEditedPrices] = useState<Record<string, number | string>>({});
  const [savedBasePrices, setSavedBasePrices] = useState<Record<string, number>>({});
  const [savingPrices, setSavingPrices] = useState(false);
  const [loadingPrices, setLoadingPrices] = useState(true);
  const { toast } = useToast();

  // Fetch existing saved base prices for this agent's subagents
  React.useEffect(() => {
    const fetchSavedPrices = async () => {
      if (!agentStoreId) return;
      setLoadingPrices(true);
      
      const { data, error } = await supabase
        .from("subagent_package_prices")
        .select("package_id, base_price")
        .eq("agent_store_id", agentStoreId)
        .is("subagent_store_id", null)
        .order("created_at", { ascending: false });
      
      if (!error && data) {
        const priceMap: Record<string, number> = {};
        // Query is ordered newest-first; if stale duplicate rows exist for the same
        // package (e.g. from a previous delete+insert race), keep only the first
        // (newest) value seen instead of letting later, older rows overwrite it.
        data.forEach((p: any) => {
          if (p.base_price !== null && p.base_price !== undefined && priceMap[p.package_id] === undefined) {
            priceMap[p.package_id] = Number(p.base_price);
          }
        });
        setSavedBasePrices(priceMap);
      }
      setLoadingPrices(false);
    };
    
    fetchSavedPrices();
  }, [agentStoreId]);

  const filteredPackages = packages.filter(p => {
    const normalizedNetwork = String(p.network || "").toLowerCase().trim().replace(/[\s-]+/g, "_");
    let networkMatch;
    if (networkFilter === "airteltigo") {
      networkMatch = normalizedNetwork === "airteltigo" || normalizedNetwork === "atbigtime" || normalizedNetwork === "atbigshare";
  } else {
      networkMatch = normalizedNetwork === networkFilter;
    }
    return networkMatch;
  });

  // Subagent base prices are fixed for MashUp (agent cost + 0.30 first 4 / + 0.60 rest)
  // and for MTN Special / Telecel Special (agent cost + 0.50).
  const mashupMarkups = React.useMemo(() => getLockedDownstreamMarkups(packages), [packages]);
  const getMashupBase = (pkg: any): number | undefined => {
    const markup = mashupMarkups[pkg.id];
    if (markup === undefined) return undefined;
    return roundMoney(Number(pkg.agent_price || pkg.price) + markup);
  };

  // Persist the fixed MashUp prices so storefronts and purchase flows read the same value.
  React.useEffect(() => {
    if (loadingPrices || !agentStoreId) return;
    const pending = packages
      .map(pkg => ({ pkg, price: getMashupBase(pkg) }))
      .filter((item): item is { pkg: any; price: number } =>
        item.price !== undefined && Math.abs((savedBasePrices[item.pkg.id] ?? -1) - item.price) > 0.001);
    if (pending.length === 0) return;

    let cancelled = false;
    (async () => {
      const synced: Record<string, number> = {};
      for (const { pkg, price } of pending) {
        const { data: existingRows, error: fetchError } = await supabase
          .from("subagent_package_prices")
          .select("id")
          .eq("agent_store_id", agentStoreId)
          .is("subagent_store_id", null)
          .eq("package_id", pkg.id)
          .order("created_at", { ascending: false });
        if (fetchError) continue;
        const { error } = existingRows && existingRows.length > 0
          ? await supabase.from("subagent_package_prices").update({ base_price: price }).eq("id", existingRows[0].id)
          : await supabase.from("subagent_package_prices").insert({ agent_store_id: agentStoreId, subagent_store_id: null, package_id: pkg.id, base_price: price });
        if (!error) synced[pkg.id] = price;
      }
      if (!cancelled && Object.keys(synced).length > 0) {
        setSavedBasePrices(prev => ({ ...prev, ...synced }));
        if (onPricesSaved) onPricesSaved();
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadingPrices, agentStoreId, packages, savedBasePrices]);

  const handlePriceChange = (packageId: string, value: string) => {
    if (mashupMarkups[packageId] !== undefined) {
      toast({ title: "Price locked", description: getLockedPriceMessage(packages.find(p => p.id === packageId)?.network) });
      return;
    }
    // Allow empty string for clearing the box - store as string for display
    setEditedPrices(prev => ({
      ...prev,
      [packageId]: value === "" ? "" : (parseFloat(value) || value)
    }));
  };

  const applyMarkup = () => {
    if (!markupPercent) {
      toast({ title: "Error", description: "Enter a markup percentage", variant: "destructive" });
      return;
    }

    const markup = parseFloat(markupPercent) / 100;
    const networkName = getNetworkLabel(networkFilter);
    
    filteredPackages.forEach(pkg => {
      if (mashupMarkups[pkg.id] !== undefined) return;
      // Use agent_price as the base (this already has admin's custom price if set)
      const basePrice = pkg.agent_price || pkg.price;
      const newPrice = basePrice * (1 + markup);
      setEditedPrices(prev => ({
        ...prev,
        [pkg.id]: parseFloat(newPrice.toFixed(2))
      }));
    });

    toast({
      title: `Markup applied to ${networkName} packages`,
      description: `All prices increased by ${markupPercent}%`
    });
  };

  const savePrices = async () => {
    try {
      setSavingPrices(true);

      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast({ title: "Sign-in required", description: "Please sign in again before saving subagent prices.", variant: "destructive" });
        return;
      }

      // Validate that no price is below base price (agent's cost price, which is already overridden with admin's custom price if set)
      for (const [packageId, priceVal] of Object.entries(editedPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;
        const pkg = packages.find(p => p.id === packageId);
        // Use agent_price as the base (this already has admin's custom price if set)
        const basePrice = pkg?.agent_price || pkg?.price || 0;
        if (isNaN(price) || price <= 0) {
          toast({
            title: "Invalid Price",
            description: "Please enter a valid price",
            variant: "destructive"
          });
          setSavingPrices(false);
          return;
        }
        if (price < basePrice) {
          toast({
            title: "Invalid Price",
            description: `Subagent price cannot be below your cost price (GHC ${basePrice.toFixed(2)})`,
            variant: "destructive"
          });
          setSavingPrices(false);
          return;
        }
      }
      
      // Save to subagent_package_prices table (NOT agent_package_prices)
      // This is the base price agents set for their subagents.
      // NOTE: this table has no DELETE policy for agents, so a delete-then-insert
      // here silently fails to delete and leaves the old row behind (the price then
      // appears to "revert" on refresh because a stale row wins the lookup). Instead,
      // update the existing row if one exists, otherwise insert.
      for (const [packageId, priceVal] of Object.entries(editedPrices)) {
        const price = typeof priceVal === "string" ? parseFloat(priceVal) : priceVal;

        const { data: existingRows, error: fetchExistingError } = await supabase
          .from("subagent_package_prices")
          .select("id")
          .eq("agent_store_id", agentStoreId)
          .is("subagent_store_id", null)
          .eq("package_id", packageId)
          .order("created_at", { ascending: false });

        if (fetchExistingError) throw fetchExistingError;

        if (existingRows && existingRows.length > 0) {
          // Update the most recent row (if duplicates exist from before this fix,
          // they'll be cleaned up separately; updating the newest keeps reads correct).
          const { error } = await supabase
            .from("subagent_package_prices")
            .update({ base_price: price })
            .eq("id", existingRows[0].id);

          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("subagent_package_prices")
            .insert({
              agent_store_id: agentStoreId,
              subagent_store_id: null,
              package_id: packageId,
              base_price: price
            });

          if (error) throw error;
        }
      }

      // Update local saved prices state with the new values (convert to numbers)
      const numericPrices: Record<string, number> = {};
      Object.entries(editedPrices).forEach(([k, v]) => {
        numericPrices[k] = typeof v === "string" ? parseFloat(v) : v;
      });
      setSavedBasePrices(prev => ({ ...prev, ...numericPrices }));
      setEditedPrices({});
      setMarkupPercent("");
      toast({ title: "Success", description: "Subagent base prices saved successfully" });
      
      // Refresh data to show saved prices
      if (onPricesSaved) onPricesSaved();
    } catch (error: any) {
      console.error("[v0] Error saving prices:", error);
      const description = error?.code === "42501"
        ? "Your agent account is not authorized for this store. Refresh the dashboard and try again."
        : "Failed to save prices. Please try again.";
      toast({ title: "Error", description, variant: "destructive" });
    } finally {
      setSavingPrices(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 flex-wrap">
          {[
            { key: "mtn", label: "MTN" },
            { key: "mtn_express", label: "MTN Express" },
            { key: "airteltigo", label: "AirtelTigo" },
            { key: "telecel", label: "Telecel" },
            { key: "mtn_special", label: "MTN Special" },
            { key: "mtn_instant", label: "MTN Instant" },
{ key: "mtn_bmi", label: "MTN BMI" },
            { key: "telecel_special", label: "Telecel Special" },
            { key: "mashup", label: "MTN MashUp" },
          ].filter(({ key }) => (bmiEnabled || !isMtnBmiNetwork(key)) && (!isSpecialNetwork(key) || packages.some(p => String(p.network ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_") === key)) && isSpecialOfferListed(key, packages)).map(({ key, label }) => (
            <Button
              key={key}
              variant={networkFilter === key ? "hero" : "outline"}
              size="sm"
              onClick={() => setNetworkFilter(key)}
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">Markup:</span>
          <Input
            type="number"
            placeholder="+10"
            value={markupPercent}
            onChange={e => setMarkupPercent(e.target.value)}
            className="w-20 h-8 text-sm"
          />
          <Button variant="outline" size="sm" onClick={applyMarkup}>
            <Percent className="h-3 w-3 mr-1" /> Apply
          </Button>
        </div>
        {Object.keys(editedPrices).length > 0 && (
          <Button variant="hero" size="sm" onClick={savePrices} disabled={savingPrices}>
            <Save className="h-4 w-4 mr-1" />
            {savingPrices ? "Saving..." : "Save Prices"}
          </Button>
        )}
      </div>

      <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 text-sm">
        <p className="font-semibold">USE Markup if you feel lazy and do not want to edit each GB price one by one <br /> 💡 Markup Explanation (Remember to click save after applying markup)</p>
        <p className="text-xs text-muted-foreground mt-2">
          Markup changes all subagent selling prices for the selected network based on the percentage you want all prices to be increased by. Markup is applied to the <strong>Base Price</strong> (agent cost). For example, if Base Price = GHC 4.10, +10% gives GHC 4.51. After applying, you must click <strong>"Save Prices"</strong> to keep the changes. The markup affects only the currently selected network (<strong>{getNetworkLabel(networkFilter)}</strong>).
        </p>
      </div>

      <p className="text-sm text-muted-foreground">Subagent profit = Their Selling Price - Your Cost Price. Use markup to increase all subagent prices by a % (based on your cost price).</p>
      {isLockedPricingNetwork(networkFilter) && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm">
          {getLockedPriceMessage(networkFilter)} {getLockedProfitDescription(networkFilter)}
        </div>
      )}

      <Card className="border-border">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Size</TableHead>
                <TableHead>Your Cost Price</TableHead>
                <TableHead>Subagent Base Price</TableHead>
                <TableHead>Your Profit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingPrices ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                    Loading prices...
                  </TableCell>
                </TableRow>
              ) : filteredPackages.length > 0 ? (
                filteredPackages.map(pkg => {
                  const basePrice = pkg.agent_price || pkg.price;
                  const lockedPrice = getMashupBase(pkg);
                  const isLocked = lockedPrice !== undefined;
                  const displayPrice = isLocked ? lockedPrice : (editedPrices[pkg.id] ?? savedBasePrices[pkg.id] ?? basePrice);
                  const profit = Number(displayPrice) - basePrice;
                  
                  return (
  <TableRow key={pkg.id} className={pkg.active === false ? "opacity-60" : ""}>
  <TableCell className="font-display font-bold">{getPackageDisplayName(pkg)}{pkg.active === false && <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Not available</span>}</TableCell>
                      <TableCell className="text-muted-foreground">GHC {Number(basePrice).toFixed(2)}</TableCell>
                      <TableCell>
                        <Input
                          type="number"
                          step="0.01"
                          min={basePrice}
                          value={displayPrice}
                          readOnly={isLocked}
                          aria-readonly={isLocked}
                          title={isLocked ? getLockedPriceMessage(pkg.network) : undefined}
                          onFocus={isLocked ? () => toast({ title: "Price locked", description: getLockedPriceMessage(pkg.network) }) : undefined}
                          onChange={e => handlePriceChange(pkg.id, e.target.value)}
                          className={`w-24 h-8 ${isLocked ? "cursor-not-allowed bg-muted" : ""}`}
                        />
                      </TableCell>
                      <TableCell className={`font-semibold ${profit >= 0 ? "text-green-400" : "text-destructive"}`}>
                        GHC {profit.toFixed(2)}
                      </TableCell>
                    </TableRow>
                  );
                })
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                    No data packages are available for {getNetworkLabel(networkFilter)}. If an admin switched a package off, it should still appear here marked “Not available.” Refresh the dashboard to reload the latest package list.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </Card>
    </div>
  );
}
