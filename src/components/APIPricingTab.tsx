import { useState, useEffect, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Loader2, Search, Save, User, Package, CheckCircle, Lock } from "lucide-react";
import { toast } from "@/hooks/use-toast";

const PROVIDER_LABELS: Record<string, string> = {
  tsk: "TSK Connect",
  dakazina: "Dakazina",
  ghdataconnect: "GHDataConnect",
  maptech: "Maptech",
};

const LOCK_NETWORKS: { key: string; label: string; providers: string[] }[] = [
  { key: "mtn", label: "MTN", providers: ["tsk", "dakazina", "ghdataconnect"] },
  { key: "mtn_express", label: "MTN Express", providers: ["tsk", "dakazina", "ghdataconnect"] },
  { key: "telecel", label: "Telecel", providers: ["tsk", "ghdataconnect", "maptech"] },
  { key: "airteltigo", label: "AirtelTigo", providers: ["tsk", "ghdataconnect", "maptech"] },
  { key: "atbigtime", label: "AT BigTime", providers: ["ghdataconnect"] },
  { key: "mtn_special", label: "MTN Special", providers: ["maptech"] },
  { key: "telecel_special", label: "Telecel Special", providers: ["maptech"] },
];

const UNEXPECTED_RESPONSE = "Server returned an unexpected response, please try again";

async function readFunctionError(error: any): Promise<string> {
  const ctx = error?.context;
  if (ctx && typeof ctx.text === "function") {
    try {
      const text = await ctx.text();
      const parsed = JSON.parse(text);
      if (parsed && typeof parsed.error === "string") return parsed.error;
    } catch {
      return UNEXPECTED_RESPONSE;
    }
    return UNEXPECTED_RESPONSE;
  }
  return typeof error?.message === "string" && error.message ? error.message : UNEXPECTED_RESPONSE;
}

interface DataPackage {
  id: string;
  network: string;
  size_gb: number;
  price?: number;
  agent_price?: number;
  api_price?: number;
  active?: boolean;
}

interface APIUser {
  id: string;
  full_name?: string;
  email?: string;
  user_email?: string;
  store_name?: string;
  wallet: number;
  active: boolean;
  custom_price: boolean;
  topup_reference?: string;
  api_key?: string;
}

interface CustomPrice {
  package_id: string;
  custom_price: number;
}

interface APIPricingTabProps {
  supabase: any;
  packages: DataPackage[];
}

export function APIPricingTab({ supabase, packages }: APIPricingTabProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [exactMatch, setExactMatch] = useState(false);
  const [searching, setSearching] = useState(false);
  const [apiUsers, setApiUsers] = useState<APIUser[]>([]);
  const [selectedUser, setSelectedUser] = useState<APIUser | null>(null);
  const [existingPrices, setExistingPrices] = useState<Record<string, number>>({});
  const [customPrices, setCustomPrices] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [loadingPrices, setLoadingPrices] = useState(false);
  const [savedLocks, setSavedLocks] = useState<Record<string, string>>({});
  const [lockChoices, setLockChoices] = useState<Record<string, string>>({});
  const [savingLocks, setSavingLocks] = useState(false);

  // active field may be undefined if not in DB — default to showing all packages
  const activePackages = packages.filter((p) => p.active !== false);

  const searchUsers = useCallback(async () => {
    if (!searchTerm.trim()) return;
    setSearching(true);
    setSelectedUser(null);
    setExistingPrices({});
    setCustomPrices({});
    try {
      const term = searchTerm.trim();

      // Check if term looks like a UUID
      const isLikelyUUID = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i.test(term);

      // Handle topup_reference with/without "us" suffix for users
      // e.g., search for "5326" should match "5326us", and search for "5326us" should match "5326us"
      const topupVariants = [`topup_reference.ilike.%${term}%`];
      if (!term.endsWith('us')) {
        topupVariants.push(`topup_reference.ilike.%${term}us%`);
      } else if (term.length > 2) {
        const withoutUs = term.slice(0, -2);
        topupVariants.push(`topup_reference.ilike.%${withoutUs}%`);
      }

      // Build OR filter across text columns + optional UUID exact match
      const filters = [
        ...topupVariants,
        `full_name.ilike.%${term}%`,
        `email.ilike.%${term}%`,
        `user_email.ilike.%${term}%`,
        `store_name.ilike.%${term}%`,
      ];

      // Only add UUID exact matches if the term is a valid UUID format
      if (isLikelyUUID) {
        filters.push(`id.eq.${term}`);
        filters.push(`identity_id.eq.${term}`);
      }

      const { data, error } = await supabase
        .from("api_users")
        .select("id, full_name, user_email, email, store_name, wallet, active, custom_price, topup_reference, identity_id, api_key")
        .or(filters.join(","))
        .limit(20);

      if (error) throw error;

      // Apply exact match filter client-side if checkbox is checked
      let results = (data as APIUser[]) || [];
      if (exactMatch && results.length > 0) {
        const tl = term.toLowerCase();
        results = results.filter((u) =>
          u.topup_reference?.toLowerCase() === tl ||
          u.full_name?.toLowerCase() === tl ||
          u.email?.toLowerCase() === tl ||
          u.user_email?.toLowerCase() === tl ||
          u.store_name?.toLowerCase() === tl
        );
      }

      setApiUsers(results);
      if (results.length === 0) {
        toast({ title: "No API user found", description: `No results for "${term}". Try topup reference, name, email, store name or user ID.`, variant: "destructive" });
      }
    } catch (err: any) {
      toast({ title: "Search failed", description: err.message, variant: "destructive" });
    } finally {
      setSearching(false);
    }
  }, [searchTerm, exactMatch, supabase]);

  const selectUser = useCallback(async (user: APIUser) => {
    setSelectedUser(user);
    setLoadingPrices(true);
    setCustomPrices({});
    setSavedLocks({});
    setLockChoices({});
    try {
      const { data: lockRows, error: lockErr } = await supabase
        .from("api_user_provider_locks")
        .select("network_key, provider_key, enabled")
        .eq("api_user_id", user.id);
      if (lockErr) {
        toast({ title: "Failed to load provider locks", description: lockErr.message, variant: "destructive" });
      } else {
        const lockMap: Record<string, string> = {};
        (lockRows || []).forEach((r: { network_key: string; provider_key: string; enabled: boolean }) => {
          if (r.enabled) lockMap[r.network_key] = r.provider_key;
        });
        setSavedLocks(lockMap);
        setLockChoices(lockMap);
      }
      const { data, error } = await supabase
        .from("api_user_package_prices")
        .select("package_id, custom_price")
        .eq("api_user_id", user.id);
      if (error) throw error;
      const priceMap: Record<string, number> = {};
      (data || []).forEach((row: CustomPrice) => {
        priceMap[row.package_id] = row.custom_price;
      });
      setExistingPrices(priceMap);
      // Pre-fill inputs with existing custom prices
      const inputMap: Record<string, string> = {};
      (data || []).forEach((row: CustomPrice) => {
        inputMap[row.package_id] = String(row.custom_price);
      });
      setCustomPrices(inputMap);
    } catch (err: any) {
      toast({ title: "Failed to load existing prices", description: err.message, variant: "destructive" });
    } finally {
      setLoadingPrices(false);
    }
  }, [supabase]);

  const saveCustomPrices = async () => {
    if (!selectedUser) return;
    const entries = Object.entries(customPrices).filter(([, v]) => {
      if (v.trim() === "") return false;
      const n = Number(v);
      return Number.isFinite(n) && n >= 0;
    });
    if (entries.length === 0) {
      toast({ title: "Enter at least one price" });
      return;
    }
    if (entries.length > 500) {
      toast({ title: "Too many prices", description: "Maximum 500 prices per save.", variant: "destructive" });
      return;
    }
    if (!selectedUser.api_key) {
      toast({ title: "Save failed", description: "This API user has no api_key.", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      const custom_prices = entries.map(([package_id, custom_price]) => ({
        package_id,
        custom_price: Number(custom_price),
      }));

      const { data, error } = await supabase.functions.invoke("admin-set-custom-prices", {
        body: { api_key: selectedUser.api_key, custom_prices },
      });
      if (error) throw new Error(await readFunctionError(error));

      let result: any = data;
      if (typeof data === "string") {
        try {
          result = JSON.parse(data);
        } catch {
          throw new Error(UNEXPECTED_RESPONSE);
        }
      }
      if (!result || typeof result !== "object") throw new Error(UNEXPECTED_RESPONSE);
      if (result.error) throw new Error(String(result.error));

      const name = selectedUser.store_name || selectedUser.user_email || selectedUser.email;
      toast({ title: `Saved ${result.custom_prices_set ?? custom_prices.length} custom prices for ${name}` });
      await selectUser(selectedUser);
    } catch (err: any) {
      toast({ title: "Save failed", description: err.message || UNEXPECTED_RESPONSE, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const saveProviderLocks = async () => {
    if (!selectedUser) return;
    setSavingLocks(true);
    try {
      for (const net of LOCK_NETWORKS) {
        const choice = lockChoices[net.key] || "";
        if (choice) {
          const { error } = await supabase
            .from("api_user_provider_locks")
            .upsert(
              { api_user_id: selectedUser.id, network_key: net.key, provider_key: choice, enabled: true },
              { onConflict: "api_user_id,network_key" }
            );
          if (error) throw error;
        } else {
          const { error } = await supabase
            .from("api_user_provider_locks")
            .delete()
            .eq("api_user_id", selectedUser.id)
            .eq("network_key", net.key);
          if (error) throw error;
        }
      }
      const next: Record<string, string> = {};
      Object.entries(lockChoices).forEach(([k, v]) => {
        if (v) next[k] = v;
      });
      setSavedLocks(next);
      toast({ title: "Provider lock saved" });
    } catch (err: any) {
      toast({ title: "Failed to save provider lock", description: err?.message || String(err), variant: "destructive" });
    } finally {
      setSavingLocks(false);
    }
  };

  const activeLockBadges = LOCK_NETWORKS.filter((n) => savedLocks[n.key]).map(
    (n) => `${n.label} → ${PROVIDER_LABELS[savedLocks[n.key]] || savedLocks[n.key]}`
  );

  const groupedPackages = activePackages.reduce((acc, pkg) => {
    const key = pkg.network.toUpperCase();
    if (!acc[key]) acc[key] = [];
    acc[key].push(pkg);
    return acc;
  }, {} as Record<string, DataPackage[]>);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <User className="h-5 w-5" />
            Set Custom API Package Prices
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Search for an API user by top-up reference, full name, email or store name and set custom prices per package. These override the default API price for that user only.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Search */}
          <div className="space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by top-up reference, name, email or store name..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing) searchUsers();
                  }}
                  className="pl-10"
                />
              </div>
              <Button onClick={searchUsers} disabled={searching || !searchTerm.trim()}>
                {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                Search
              </Button>
            </div>
            <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer select-none">
              <input
                type="checkbox"
                checked={exactMatch}
                onChange={(e) => setExactMatch(e.target.checked)}
                className="rounded border-border"
              />
              Exact match only (search for the exact value you typed, not partial matches)
            </label>
          </div>

          {/* User results */}
          {apiUsers.length > 0 && !selectedUser && (
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">Select a user to set prices</Label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {apiUsers.map((user) => (
                  <button
                    key={user.id}
                    onClick={() => selectUser(user)}
                    className="flex items-start gap-3 p-3 rounded-lg border border-border hover:border-primary hover:bg-primary/5 text-left transition-colors"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-sm truncate">{user.store_name || user.full_name || user.user_email || user.email || "Unnamed"}</div>
                      <div className="text-xs text-muted-foreground truncate">{user.full_name ? `${user.full_name} — ` : ""}{user.user_email || user.email}</div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        {user.topup_reference && (
                          <Badge variant="outline" className="text-xs font-mono text-cyan-400 border-cyan-500/40">{user.topup_reference}</Badge>
                        )}
                        {user.custom_price && <Badge className="text-xs bg-blue-500/20 text-blue-400 border-blue-500/30">Custom Prices</Badge>}
                        <Badge variant={user.active ? "default" : "secondary"} className="text-xs">{user.active ? "Active" : "Inactive"}</Badge>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Selected user + price editor */}
          {selectedUser && (
            <div className="space-y-4">
              {/* Selected user header */}
              <div className="flex items-center justify-between p-3 rounded-lg bg-primary/5 border border-primary/20">
                <div>
                  <div className="font-semibold">{selectedUser.store_name || selectedUser.full_name || selectedUser.user_email || selectedUser.email || "Unnamed"}</div>
                  <div className="text-xs text-muted-foreground">{selectedUser.full_name ? `${selectedUser.full_name} — ` : ""}{selectedUser.user_email || selectedUser.email} &bull; Balance: GHC {Number(selectedUser.wallet || 0).toFixed(2)}</div>
                  {activeLockBadges.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {activeLockBadges.map((b) => (
                        <Badge key={b} className="text-xs bg-amber-500/20 text-amber-400 border-amber-500/30">Locked: {b}</Badge>
                      ))}
                    </div>
                  )}
                  {selectedUser.topup_reference && (
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className="text-xs text-muted-foreground">Top-up Ref:</span>
                      <span className="font-mono font-bold text-cyan-400 text-xs">{selectedUser.topup_reference}</span>
                    </div>
                  )}
                </div>
                <Button variant="outline" size="sm" onClick={() => { setSelectedUser(null); setApiUsers([]); setSearchTerm(""); }}>
                  Change User
                </Button>
              </div>

              {loadingPrices ? (
                <div className="flex items-center gap-2 text-muted-foreground py-4">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading existing prices...
                </div>
              ) : (
                <div className="space-y-4">
                  {Object.entries(groupedPackages).map(([network, pkgs]) => (
                    <div key={network} className="space-y-2">
                      <Label className="text-sm font-semibold text-primary">{network}</Label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {pkgs.sort((a, b) => a.size_gb - b.size_gb).map((pkg) => {
                          const hasCustom = existingPrices[pkg.id] !== undefined;
                          const inputVal = customPrices[pkg.id] ?? "";
                          return (
                            <div key={pkg.id} className={`border rounded-lg p-3 space-y-2 ${hasCustom ? "border-blue-500/30 bg-blue-500/5" : "border-border"}`}>
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                  <Package className="h-3.5 w-3.5 text-muted-foreground" />
                                  <span className="font-medium text-sm">{pkg.size_gb}GB</span>
                                </div>
                                {hasCustom && <CheckCircle className="h-3.5 w-3.5 text-blue-400" />}
                              </div>
                              <div className="text-xs text-muted-foreground space-y-0.5">
                                <div>Default API price: <span className="font-medium text-foreground">GHC {pkg.api_price?.toFixed(2)}</span></div>
                                {hasCustom && <div>Current custom: <span className="font-medium text-blue-400">GHC {existingPrices[pkg.id]?.toFixed(2)}</span></div>}
                              </div>
                              <div className="space-y-1">
                                <Label className="text-xs">Custom Price (GHC)</Label>
                                <Input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  placeholder={`Default: ${pkg.api_price?.toFixed(2)}`}
                                  value={inputVal}
                                  onChange={(e) => setCustomPrices((prev) => ({ ...prev, [pkg.id]: e.target.value }))}
                                  className="h-8 text-sm"
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  <Button onClick={saveCustomPrices} disabled={saving} className="w-full sm:w-auto">
                    {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                    Save Custom Prices for {selectedUser.store_name || selectedUser.user_email || selectedUser.email}
                  </Button>
                </div>
              )}

              <div className="space-y-3 rounded-lg border border-border p-3 sm:p-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <Lock className="h-4 w-4 text-amber-400" />
                  <Label className="text-sm font-semibold">Provider lock</Label>
                  {activeLockBadges.map((text) => (
                    <Badge key={text} className="text-xs bg-amber-500/20 text-amber-400 border-amber-500/30">
                      Locked: {text}
                    </Badge>
                  ))}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {LOCK_NETWORKS.map((net) => (
                    <div key={net.key} className="space-y-1">
                      <Label htmlFor={`lock-${net.key}`} className="text-xs">{net.label}</Label>
                      <select
                        id={`lock-${net.key}`}
                        value={lockChoices[net.key] || ""}
                        onChange={(e) => setLockChoices((prev) => ({ ...prev, [net.key]: e.target.value }))}
                        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm text-foreground"
                      >
                        <option value="">Normal routing (no lock)</option>
                        {net.providers.map((p) => (
                          <option key={p} value={p}>{PROVIDER_LABELS[p]}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <Button onClick={saveProviderLocks} disabled={savingLocks} className="w-full sm:w-auto">
                  {savingLocks ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Save className="h-4 w-4 mr-2" />}
                  Save provider lock
                </Button>
                <p className="text-xs text-muted-foreground">
                  Locked networks send this API user&apos;s orders ONLY to the chosen provider. If that provider rejects the order or can&apos;t serve that bundle size, the order is refunded to the user&apos;s API wallet automatically and is not sent to any other provider. Normal routing uses the site&apos;s Network Routing settings.
                </p>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
