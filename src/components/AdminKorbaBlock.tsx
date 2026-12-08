import { useCallback, useEffect, useState } from "react";
import { Info, Loader2, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

type KorbaBlockedNumber = {
  id: string;
  phone: string;
  reason: string | null;
  active: boolean;
  blocked_at: string;
};

const PAGE_SIZE = 100;
const UNIQUE_VIOLATION = "23505";

function describeError(error: { code?: string; message?: string }, action: "add" | "restore") {
  const message = error.message ?? "";
  if (error.code === UNIQUE_VIOLATION) return "This number is already in Korba Block.";
  if (/invalid phone number/i.test(message)) return "That doesn't look like a valid phone number. Try 024…, 233… or +233….";
  return message || `Could not ${action} this number.`;
}

export default function AdminKorbaBlock() {
  const { toast } = useToast();
  const [rows, setRows] = useState<KorbaBlockedNumber[]>([]);
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showRemoved, setShowRemoved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchPage = useCallback(
    async (from: number) => {
      let query = (supabase as any)
        .from("korba_blocked_numbers")
        .select("id, phone, reason, active, blocked_at")
        .eq("active", !showRemoved)
        .order("blocked_at", { ascending: false })
        .range(from, from + PAGE_SIZE - 1);

      if (debouncedSearch) {
        const digits = debouncedSearch.replace(/\D/g, "");
        const term = digits.length > 0 ? digits.replace(/^233/, "").replace(/^0/, "") : "";
        query = term ? query.or(`phone.ilike.%${debouncedSearch.replace(/[%,()]/g, "")}%,phone_key.ilike.%${term}%`) : query.ilike("phone", `%${debouncedSearch.replace(/[%,()]/g, "")}%`);
      }

      return (await query) as { data: KorbaBlockedNumber[] | null; error: { message: string } | null };
    },
    [showRemoved, debouncedSearch],
  );

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await fetchPage(0);
    if (error) {
      toast({ title: "Could not load Korba Block", description: error.message, variant: "destructive" });
    }
    const page = data ?? [];
    setRows(page);
    setHasMore(page.length === PAGE_SIZE);
    setLoading(false);
  }, [fetchPage, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadMore() {
    setLoadingMore(true);
    const { data, error } = await fetchPage(rows.length);
    setLoadingMore(false);
    if (error) {
      toast({ title: "Could not load more", description: error.message, variant: "destructive" });
      return;
    }
    const page = data ?? [];
    setRows((current) => [...current, ...page]);
    setHasMore(page.length === PAGE_SIZE);
  }

  async function addNumber() {
    const value = phone.trim();
    if (!value) return;
    setSaving(true);
    const { error } = await (supabase as any)
      .from("korba_blocked_numbers")
      .insert({ phone: value, reason: reason.trim() || null });
    setSaving(false);
    if (error) {
      toast({ title: "Could not add number", description: describeError(error, "add"), variant: "destructive" });
      return;
    }
    setPhone("");
    setReason("");
    toast({ title: "Added to Korba Block", description: "This number will only see EventWaves and MTN Data on *365*778# or *800*29#." });
    if (showRemoved) setShowRemoved(false);
    else await load();
  }

  async function setActive(row: KorbaBlockedNumber, active: boolean) {
    setBusyId(row.id);
    const { error } = await (supabase as any).from("korba_blocked_numbers").update({ active }).eq("id", row.id);
    setBusyId(null);
    if (error) {
      toast({
        title: active ? "Could not restore number" : "Could not remove number",
        description: describeError(error, "restore"),
        variant: "destructive",
      });
      return;
    }
    setRows((current) => current.filter((item) => item.id !== row.id));
    toast({ title: active ? "Number restored" : "Number removed", description: row.phone });
  }

  return (
    <section className="space-y-4 rounded-lg border border-border bg-card p-4">
      <div className="space-y-2">
        <h3 className="font-semibold">Korba Block</h3>
        <div className="flex items-start gap-2 rounded-md bg-muted p-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Numbers here dialling *365*778# or *800*29# only see the EventWaves menu plus MTN Data (normal MTN bundles from Korba). They can still buy that data. Use the main Blocklist to stop a number completely.
          </p>
        </div>
      </div>

      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void addNumber();
        }}
      >
        <Input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="024…, 233… or +233…" inputMode="tel" aria-label="Phone number to add to Korba Block" />
        <Input value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Reason (optional)" aria-label="Reason" />
        <Button type="submit" disabled={saving || !phone.trim()}>
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
          Add number
        </Button>
      </form>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search by phone" className="pl-9" aria-label="Search Korba Block by phone" />
        </div>
        <div className="flex items-center gap-2">
          <Switch id="korba-block-show-removed" checked={showRemoved} onCheckedChange={setShowRemoved} />
          <Label htmlFor="korba-block-show-removed" className="text-sm">Show removed</Label>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">{showRemoved ? "No removed numbers." : "No numbers in Korba Block."}</p>
      ) : (
        <div className="divide-y divide-border">
          {rows.map((row) => (
            <div key={row.id} className="flex items-center justify-between gap-3 py-3 text-sm">
              <div className="min-w-0">
                <strong>{row.phone}</strong>
                {row.reason && <p className="break-words text-xs text-muted-foreground">{row.reason}</p>}
                <p className="text-xs text-muted-foreground">Added {new Date(row.blocked_at).toLocaleString()}</p>
              </div>
              {row.active ? (
                <Button variant="outline" size="sm" disabled={busyId === row.id} onClick={() => void setActive(row, false)} aria-label={`Remove ${row.phone} from Korba Block`}>
                  {busyId === row.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                  Remove
                </Button>
              ) : (
                <Button variant="outline" size="sm" disabled={busyId === row.id} onClick={() => void setActive(row, true)} aria-label={`Restore ${row.phone} to Korba Block`}>
                  {busyId === row.id ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
                  Restore
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {hasMore && !loading && (
        <div className="flex justify-center">
          <Button variant="outline" size="sm" onClick={() => void loadMore()} disabled={loadingMore}>
            {loadingMore && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Load more
          </Button>
        </div>
      )}
    </section>
  );
}
