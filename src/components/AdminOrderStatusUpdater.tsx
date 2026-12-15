import { useMemo, useState } from "react";
import { Calendar, CheckCircle2, Loader2, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { refundStorefrontOrder } from "@/services/paystackRefund";

const networks = [
  ["all", "All networks"],
  ["mtn", "MTN"],
  ["mtn_express", "MTN Express"],
  ["telecel", "Telecel"],
  ["telecel_special", "Telecel Special"],
  ["airteltigo", "AirtelTigo"],
] as const;
const statuses = ["pending", "processing", "waiting", "in-queue", "processed", "completed", "delivered", "failed"];
const normalize = (value: string | null | undefined) => (value || "").trim().toLowerCase().replace(/[\s_]+/g, "-");
const normalizeContact = (value: string) => value.replace(/\D/g, "").replace(/^233/, "0").replace(/^00233/, "0");
const parseContacts = (value: string) => new Set(value.split(/[\n,;]+/).map(normalizeContact).filter(Boolean));

export default function AdminOrderStatusUpdater() {
  const { toast } = useToast();
  const [network, setNetwork] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fromTime, setFromTime] = useState("00:00");
  const [toTime, setToTime] = useState("23:59");
  const [fromStatus, setFromStatus] = useState("processing");
  const [toStatus, setToStatus] = useState("delivered");
  const [provider, setProvider] = useState("all");
  const [includeContacts, setIncludeContacts] = useState("");
  const [excludeContacts, setExcludeContacts] = useState("");
  const [matches, setMatches] = useState<{ id: string; network: string; fulfillment_status: string; order_status?: string; created_at: string; customer_number?: string; payment_method?: string; paystack_reference?: string; amount?: number; agent_store_id?: string; subagent_store_id?: string; sub_subagent_store_id?: string }[]>([]);
  const [loading, setLoading] = useState(false);
  const [updating, setUpdating] = useState(false);
  const canSearch = Boolean(from && to && fromStatus && toStatus && from <= to && fromTime && toTime && (from < to || fromTime <= toTime));
  const networkLabel = useMemo(() => networks.find(([value]) => value === network)?.[1], [network]);

  const preview = async () => {
    if (!canSearch) { toast({ title: "Complete the filters", description: "Choose a valid start and end date.", variant: "destructive" }); return; }
    setLoading(true);
    let query = (supabase as any).from("admin_orders").select("id, network, fulfillment_status, order_status, fulfillment_provider, created_at, customer_number, payment_method, paystack_reference, amount, agent_store_id, subagent_store_id, sub_subagent_store_id").gte("created_at", `${from}T${fromTime}:00.000Z`).lte("created_at", `${to}T${toTime}:59.999Z`).order("created_at", { ascending: false }).limit(100);
    if (network !== "all") {
      if (network === "telecel_special") {
        query = query.or("network.ilike.telecel special,network.ilike.telecel_special,network.ilike.telecel-special");
      } else {
        const networkValues = network === "mtn_express"
          ? ["mtn_express", "mtn-express", "mtnexpress"]
          : network === "airteltigo"
            ? ["airteltigo", "airtel_tigo", "airtel-tigo", "airtel", "tigo"]
            : [network];
        query = query.in("network", networkValues);
      }
    }
    const { data, error } = await query;
    setLoading(false);
    if (error) { toast({ title: "Could not preview orders", description: error.message, variant: "destructive" }); return; }
    const include = parseContacts(includeContacts);
    const exclude = parseContacts(excludeContacts);
    const filtered = (data || []).filter((row) => {
      if (provider !== "all" && row.fulfillment_provider !== provider) return false;
      // order_status is the canonical tracking field; fulfillment_status is only a fallback for older rows.
      if (normalize(row.order_status || row.fulfillment_status) !== normalize(fromStatus)) return false;
      const contact = normalizeContact(String((row as any).customer_number || ""));
      if (exclude.has(contact)) return false;
      if (include.size > 0 && !include.has(contact)) return false;
      return true;
    });
    setMatches(filtered as typeof matches);
    toast({ title: "Preview ready", description: `${filtered.length} ${networkLabel?.toLowerCase() || "matching"} order${filtered.length === 1 ? "" : "s"} found.` });
  };

  const updateOrders = async () => {
    if (!matches.length) {
      toast({ title: "No orders selected", description: "Preview matching orders before updating delivery status.", variant: "destructive" });
      return;
    }
    if (fromStatus === toStatus) {
      toast({ title: "Choose a new status", description: "The new status must differ from the current status.", variant: "destructive" });
      return;
    }
    setUpdating(true);
    const ids = matches.map((row) => row.id);
    const updatedAt = new Date().toISOString();
    const batchSize = 500;
    const batches = Array.from({ length: Math.ceil(ids.length / batchSize) }, (_, index) => ids.slice(index * batchSize, (index + 1) * batchSize));
    const results = await Promise.all(batches.map((batch) => supabase
      .from("orders")
      .update({ fulfillment_status: toStatus, order_status: toStatus, updated_at: updatedAt })
      .in("id", batch)));
    const failed = results.find((result) => result.error);
    if (failed?.error) {
      setUpdating(false);
      toast({ title: "Update failed", description: failed.error.message, variant: "destructive" });
      return;
    }
    let refundCount = 0;
    if (normalize(toStatus) === "failed") {
      const paystackOrders = matches.filter((row) => normalize(String(row.payment_method)) === "paystack" && row.paystack_reference);
      const refundResults = await Promise.all(paystackOrders.map(async (row) => {
        const storefront = row.sub_subagent_store_id ? { role: "sub_subagent" as const, id: row.sub_subagent_store_id } : row.subagent_store_id ? { role: "subagent" as const, id: row.subagent_store_id } : row.agent_store_id ? { role: "agent" as const, id: row.agent_store_id } : null;
        if (!storefront) return false;
        try {
          await refundStorefrontOrder({ orderId: row.id, actorRole: storefront.role, storefrontId: storefront.id, amount: Number((row as any).amount || (row as any).total_amount || 0), paystackReference: row.paystack_reference!, phone: row.customer_number, reason: "Automatic refund after order failed" });
          return true;
        } catch (error) {
          console.error("[v0] Automatic Paystack refund failed", row.id, error);
          return false;
        }
      }));
      refundCount = refundResults.filter(Boolean).length;
    }
    setUpdating(false);
    setMatches((rows) => rows.map((row) => ({ ...row, fulfillment_status: toStatus, order_status: toStatus })));
    toast({ title: "Orders updated", description: `${ids.length} order${ids.length === 1 ? "" : "s"} marked ${toStatus}.${refundCount ? ` ${refundCount} Paystack refund${refundCount === 1 ? "" : "s"} submitted.` : ""}` });
  };

  return <Card className="border-border">
    <CardHeader><CardTitle className="flex items-center gap-2"><CheckCircle2 className="h-5 w-5 text-primary" />Bulk order delivery status</CardTitle><p className="text-sm text-muted-foreground">Preview and update orders directly in the orders table by network, date, exact time window, and current status. Times use UTC, matching Supabase timestamps.</p></CardHeader>
    <CardContent className="space-y-5">
      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-2"><Label>Network</Label><Select value={network} onValueChange={setNetwork}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{networks.map(([value, label]) => <SelectItem key={value} value={value}>{label}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Current status</Label><Select value={fromStatus} onValueChange={setFromStatus}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{statuses.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>New status</Label><Select value={toStatus} onValueChange={setToStatus}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{statuses.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><Label>Provider</Label><Select value={provider} onValueChange={setProvider}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All providers</SelectItem><SelectItem value="spaceship">Spaceship</SelectItem><SelectItem value="bossudata">BossuData</SelectItem><SelectItem value="cledanet">Cledanet</SelectItem><SelectItem value="ghdataconnect">GHDataConnect</SelectItem></SelectContent></Select></div>
        <div className="space-y-2"><Label>From date</Label><div className="relative"><Calendar className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div></div>
        <div className="space-y-2"><Label>To date</Label><div className="relative"><Calendar className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" /><Input className="pl-9" type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div></div>
        <div className="space-y-2"><Label>From time</Label><Input type="time" value={fromTime} onChange={(event) => setFromTime(event.target.value)} /></div>
        <div className="space-y-2"><Label>To time</Label><Input type="time" value={toTime} onChange={(event) => setToTime(event.target.value)} /></div>
        <div className="flex items-end"><Button className="w-full" onClick={preview} disabled={loading || !canSearch}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}Preview matching orders</Button></div>
      </div>
      <div className="grid gap-4 md:grid-cols-2"><div className="space-y-2"><Label>Include contacts (optional)</Label><Textarea value={includeContacts} onChange={(event) => setIncludeContacts(event.target.value)} placeholder="Only these contacts will be updated when provided" rows={3} /></div><div className="space-y-2"><Label>Exclude contacts</Label><Textarea value={excludeContacts} onChange={(event) => setExcludeContacts(event.target.value)} placeholder="These contacts will always be left unchanged" rows={3} /></div></div>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-4"><div><p className="font-medium">{matches.length} orders selected</p><p className="text-sm text-muted-foreground">Only orders matching every filter will be updated.</p></div><Button onClick={updateOrders} disabled={updating || !matches.length || fromStatus === toStatus} variant="default">{updating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Update order status</Button></div>
    </CardContent>
  </Card>;
}
