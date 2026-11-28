import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getFriendlyBlockedMessage } from "@/lib/blockedMessages";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

type Props = { admin?: boolean };

type PrivateRow = {
  id: string;
  payment_reference: string;
  customer_name: string | null;
  customer_phone: string | null;
  service_name: string | null;
  amount: number;
  payment_status: string;
  confirmation_status: string;
  paid_at: string | null;
  created_at?: string | null;
};

type PublicOrderRow = {
  id: string;
  service_name: string | null;
  service_type: string | null;
  customer_phone: string | null;
  amount: number;
  payment_status: string;
  purchased_at: string | null;
};

type Purchase = {
  key: string;
  kind: "private" | "public";
  id: string;
  reference: string;
  service: string;
  customer: string;
  amount: number;
  at: string | null;
  paymentStatus: string;
  confirmationStatus: string | null;
};

type TabValue = "all" | "private" | "public";
type RangeValue = "today" | "yesterday" | "week" | "month" | "all" | "custom";

type ConfirmResult = { changed?: boolean; rows_updated?: number };

const money = (value: number) => `GHS ${value.toFixed(2)}`;

function startOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function rangeBounds(range: RangeValue, from: string, to: string): { start: Date | null; end: Date | null } {
  const today = startOfDay(new Date());
  const dayMs = 24 * 60 * 60 * 1000;
  switch (range) {
    case "today":
      return { start: today, end: new Date(today.getTime() + dayMs) };
    case "yesterday":
      return { start: new Date(today.getTime() - dayMs), end: today };
    case "week": {
      const start = new Date(today);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      return { start, end: new Date(start.getTime() + 7 * dayMs) };
    }
    case "month":
      return { start: new Date(today.getFullYear(), today.getMonth(), 1), end: new Date(today.getFullYear(), today.getMonth() + 1, 1) };
    case "custom": {
      const start = from ? startOfDay(new Date(`${from}T00:00:00`)) : null;
      const end = to ? new Date(startOfDay(new Date(`${to}T00:00:00`)).getTime() + dayMs) : null;
      return { start, end };
    }
    default:
      return { start: null, end: null };
  }
}

export default function SubscriptionPaymentsPanel({ admin = false }: Props) {
  const { toast } = useToast();
  const [privateRows, setPrivateRows] = useState<PrivateRow[]>([]);
  const [publicRows, setPublicRows] = useState<PublicOrderRow[]>([]);
  const [search, setSearch] = useState("");
  const [whatsapp, setWhatsapp] = useState("+233274467682");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [publicError, setPublicError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [tab, setTab] = useState<TabValue>("all");
  const [range, setRange] = useState<RangeValue>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");

  const load = useCallback(async () => {
    if (!admin) return;
    setLoading(true);
    setLoadError(null);
    setPublicError(null);
    const [privateResult, publicResult, settingsResult] = await Promise.all([
      supabase.rpc("private_share_admin_list_subscriptions" as never, { p_limit: 500 } as never),
      supabase.rpc("admin_list_service_purchases" as never, { p_limit: 5000 } as never),
      supabase.from("subscription_settings").select("whatsapp_number").eq("id", true).maybeSingle(),
    ]);
    if (privateResult.error) {
      setPrivateRows([]);
      setLoadError(privateResult.error.message);
      toast({ title: "Could not load private subscriptions", description: privateResult.error.message, variant: "destructive" });
    } else {
      setPrivateRows((privateResult.data as unknown as PrivateRow[]) || []);
    }
    if (publicResult.error) {
      setPublicRows([]);
      setPublicError(publicResult.error.message);
    } else {
      setPublicRows(((publicResult.data as unknown as PublicOrderRow[]) || []).filter((row) => row.service_type === "public_shared"));
    }
    if (settingsResult.data?.whatsapp_number) setWhatsapp(settingsResult.data.whatsapp_number);
    setLoading(false);
  }, [admin, toast]);

  useEffect(() => { load(); }, [load]);

  const saveWhatsapp = async () => {
    const { error } = await supabase.rpc("set_subscription_settings", { p_whatsapp_number: whatsapp });
    if (error) toast({ title: "Could not save WhatsApp number", description: error.message, variant: "destructive" });
    else toast({ title: "WhatsApp destination updated" });
  };

  const confirm = async (id: string) => {
    setConfirmingId(id);
    const { data, error } = await supabase.rpc("private_share_admin_confirm_subscription" as never, { p_id: id } as never);
    setConfirmingId(null);
    const result = data as unknown as ConfirmResult | null;
    if (error) {
      toast({ title: "Could not confirm payment", description: error.message, variant: "destructive" });
    } else if (!result || result.changed !== true || result.rows_updated !== 1) {
      toast({ title: "Nothing was changed", description: "The subscription was not confirmed. Refresh and try again.", variant: "destructive" });
    } else {
      toast({ title: "Payment reviewed", description: "Marked as reviewed by an admin. This does not assign a private-share account." });
    }
    load();
  };

  const purchases = useMemo<Purchase[]>(() => {
    const privatePurchases: Purchase[] = privateRows.map((row) => ({
      key: `private-${row.id}`,
      kind: "private",
      id: row.id,
      reference: row.payment_reference,
      service: row.service_name || "Private share",
      customer: row.customer_name || row.customer_phone || "—",
      amount: Number(row.amount) || 0,
      at: row.paid_at ?? row.created_at ?? null,
      paymentStatus: row.payment_status,
      confirmationStatus: row.confirmation_status,
    }));
    const publicPurchases: Purchase[] = publicRows.map((row) => ({
      key: `public-${row.id}`,
      kind: "public",
      id: row.id,
      reference: row.id.slice(0, 8),
      service: row.service_name || "Public share",
      customer: row.customer_phone || "—",
      amount: Number(row.amount) || 0,
      at: row.purchased_at,
      paymentStatus: row.payment_status,
      confirmationStatus: null,
    }));
    return [...privatePurchases, ...publicPurchases].sort((a, b) => new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime());
  }, [privateRows, publicRows]);

  const inTab = useMemo(() => purchases.filter((p) => tab === "all" || p.kind === tab), [purchases, tab]);

  const { start, end } = rangeBounds(range, customFrom, customTo);
  const inRange = useMemo(
    () => inTab.filter((p) => {
      if (!start && !end) return true;
      if (!p.at) return false;
      const time = new Date(p.at).getTime();
      return (!start || time >= start.getTime()) && (!end || time < end.getTime());
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inTab, range, customFrom, customTo],
  );

  const needle = search.toLowerCase();
  const visible = inRange.filter((p) => [p.reference, p.service, p.customer].some((value) => value.toLowerCase().includes(needle)));

  const paid = inRange.filter((p) => p.paymentStatus === "paid");
  const revenue = paid.reduce((sum, p) => sum + p.amount, 0);
  const privateRevenue = paid.filter((p) => p.kind === "private").reduce((sum, p) => sum + p.amount, 0);
  const publicRevenue = paid.filter((p) => p.kind === "public").reduce((sum, p) => sum + p.amount, 0);

  if (!admin) {
    return <Card><CardContent className="pt-6 text-sm text-muted-foreground">Paid subscriptions are not available for this account.</CardContent></Card>;
  }

  return <Card>
    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-4">
      <CardTitle>Paid subscriptions</CardTitle>
      <div className="flex items-center gap-2"><Input value={whatsapp} onChange={(event) => setWhatsapp(event.target.value)} aria-label="Subscription WhatsApp number" /><Button onClick={saveWhatsapp}>Save number</Button></div>
    </CardHeader>
    <CardContent className="space-y-4">
      <Tabs value={tab} onValueChange={(value) => setTab(value as TabValue)}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="private">Private share</TabsTrigger>
          <TabsTrigger value="public">Public share</TabsTrigger>
        </TabsList>
      </Tabs>

      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <p className="text-xs text-muted-foreground">Period</p>
          <Select value={range} onValueChange={(value) => setRange(value as RangeValue)}>
            <SelectTrigger className="w-40" aria-label="Revenue period"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="today">Today</SelectItem>
              <SelectItem value="yesterday">Yesterday</SelectItem>
              <SelectItem value="week">This week</SelectItem>
              <SelectItem value="month">This month</SelectItem>
              <SelectItem value="custom">Custom range</SelectItem>
              <SelectItem value="all">All time</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {range === "custom" && <>
          <div className="space-y-1"><p className="text-xs text-muted-foreground">From</p><Input type="date" value={customFrom} onChange={(event) => setCustomFrom(event.target.value)} aria-label="From date" /></div>
          <div className="space-y-1"><p className="text-xs text-muted-foreground">To</p><Input type="date" value={customTo} onChange={(event) => setCustomTo(event.target.value)} aria-label="To date" /></div>
        </>}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border p-3">
          <p className="text-xs text-muted-foreground">{tab === "all" ? "Total revenue" : tab === "private" ? "Private share revenue" : "Public share revenue"}</p>
          <p className="text-xl font-semibold text-foreground">{money(revenue)}</p>
          <p className="text-xs text-muted-foreground">{paid.length} paid purchase{paid.length === 1 ? "" : "s"}</p>
        </div>
        {tab === "all" && <>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Private share</p>
            <p className="text-xl font-semibold text-foreground">{money(privateRevenue)}</p>
            <p className="text-xs text-muted-foreground">{paid.filter((p) => p.kind === "private").length} purchases</p>
          </div>
          <div className="rounded-lg border border-border p-3">
            <p className="text-xs text-muted-foreground">Public share</p>
            <p className="text-xl font-semibold text-foreground">{money(publicRevenue)}</p>
            <p className="text-xs text-muted-foreground">{paid.filter((p) => p.kind === "public").length} purchases</p>
          </div>
        </>}
      </div>

      <div className="flex gap-2"><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search reference, service, customer, or phone" /><Button variant="outline" onClick={load}>Refresh</Button></div>
      <p className="text-xs text-muted-foreground">Payment and admin review are tracked here. Account assignment is a separate step and is not shown or changed by this table.</p>
      {loadError && <p role="alert" className="text-sm text-destructive">Private subscriptions could not be loaded: {getFriendlyBlockedMessage(loadError) ?? loadError}</p>}
      {publicError && <p role="alert" className="text-sm text-destructive">Public share purchases could not be loaded: {getFriendlyBlockedMessage(publicError) ?? publicError}</p>}
      <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>Type</TableHead><TableHead>Reference</TableHead><TableHead>Service</TableHead><TableHead>Customer</TableHead><TableHead>Amount</TableHead><TableHead>Paid at</TableHead><TableHead>Payment</TableHead><TableHead>Admin review</TableHead><TableHead>Action</TableHead></TableRow></TableHeader><TableBody>
        {loading ? <TableRow><TableCell colSpan={9}>Loading subscriptions...</TableCell></TableRow>
          : visible.length === 0 ? <TableRow><TableCell colSpan={9}>No purchases found for this period.</TableCell></TableRow>
          : visible.map((row) => {
            const canConfirm = row.kind === "private" && row.paymentStatus === "paid" && row.confirmationStatus === "pending";
            return <TableRow key={row.key}>
              <TableCell><Badge variant="outline">{row.kind === "private" ? "Private" : "Public"}</Badge></TableCell>
              <TableCell className="font-mono text-xs">{row.reference}</TableCell>
              <TableCell>{row.service}</TableCell>
              <TableCell>{row.customer}</TableCell>
              <TableCell>{money(row.amount)}</TableCell>
              <TableCell>{row.at ? new Date(row.at).toLocaleString() : "—"}</TableCell>
              <TableCell><Badge variant={row.paymentStatus === "paid" ? "default" : "secondary"}>{row.paymentStatus}</Badge></TableCell>
              <TableCell>{row.confirmationStatus ? <Badge variant={row.confirmationStatus === "confirmed" ? "default" : "secondary"}>{row.confirmationStatus}</Badge> : "—"}</TableCell>
              <TableCell>{canConfirm && <Button size="sm" disabled={confirmingId === row.id} onClick={() => confirm(row.id)}>{confirmingId === row.id ? "Confirming..." : "Confirm"}</Button>}</TableCell>
            </TableRow>;
          })}
      </TableBody></Table></div>
    </CardContent>
  </Card>;
}
