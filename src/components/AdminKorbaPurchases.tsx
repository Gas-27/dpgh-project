import { useEffect, useMemo, useState } from "react";
import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { AlertTriangle, ChevronLeft, ChevronRight, Copy, Loader2, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const PAGE_SIZE = 50;

type KorbaRow = {
  id: string;
  created_at: string;
  product_type: string;
  network_code: string | null;
  package_code: string | null;
  customer_number: string | null;
  amount: number | string | null;
  status: string;
  source: string;
  wallet_owner_type: string | null;
  wallet_owner_id: string | null;
  owner_name: string | null;
  owner_email: string | null;
  transaction_id: string | null;
  provider_reference: string | null;
  refunded_at: string | null;
  status_checked_at: string | null;
};

type KorbaResult = { total: number; total_amount: number; rows: KorbaRow[] };
type DateRange = "all" | "today" | "7d" | "30d" | "custom";

const money = (value: unknown) => `GH₵ ${Number(value ?? 0).toFixed(2)}`;

const STATUS_CLASS: Record<string, string> = {
  completed: "bg-green-600/20 text-green-400 border border-green-600/30",
  pending: "bg-yellow-600/20 text-yellow-400 border border-yellow-600/30",
  failed: "bg-red-600/20 text-red-400 border border-red-600/30",
  refunded: "bg-amber-500/20 text-amber-400 border border-amber-500/30",
};

const OWNER_CLASS: Record<string, string> = {
  agent: "bg-green-500/10 text-green-400 border-green-500/30",
  subagent: "bg-purple-500/10 text-purple-400 border-purple-500/30",
  subsubagent: "bg-cyan-500/10 text-cyan-400 border-cyan-500/30",
  customer: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  ussd: "bg-orange-500/10 text-orange-400 border-orange-500/30",
};

const OWNER_LABEL: Record<string, string> = {
  agent: "Agent",
  subagent: "Subagent",
  subsubagent: "Sub-subagent",
  customer: "Customer",
  ussd: "USSD",
};

const SOURCE_LABEL: Record<string, string> = { storefront: "Storefront", dashboard: "Dashboard", ussd: "USSD" };

function dateBounds(range: DateRange, customFrom: string, customTo: string): { from: string | null; to: string | null } {
  const now = new Date();
  if (range === "today") {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { from: start.toISOString(), to: null };
  }
  if (range === "7d") return { from: new Date(now.getTime() - 7 * 86400000).toISOString(), to: null };
  if (range === "30d") return { from: new Date(now.getTime() - 30 * 86400000).toISOString(), to: null };
  if (range === "custom") {
    const from = customFrom ? new Date(`${customFrom}T00:00:00`).toISOString() : null;
    const to = customTo ? new Date(`${customTo}T23:59:59.999`).toISOString() : null;
    return { from, to };
  }
  return { from: null, to: null };
}

/** GH₵ value embedded in a package code, e.g. "RACT_Data_GHC_399_Others" -> 399. */
function packageCodePrice(row: KorbaRow): number | null {
  if (row.product_type !== "data" || !row.package_code) return null;
  const match = row.package_code.match(/GHC[_\s-]?(\d+(?:\.\d+)?)/i);
  return match ? Number(match[1]) : null;
}

function priceMismatch(row: KorbaRow): { codePrice: number; severe: boolean } | null {
  const codePrice = packageCodePrice(row);
  if (codePrice == null) return null;
  const amount = Number(row.amount ?? 0);
  if (codePrice - amount < 1 || codePrice < amount * 1.5) return null;
  return { codePrice, severe: amount <= 0 || codePrice >= amount * 3 };
}

function StatusBadge({ status }: { status: string }) {
  return <Badge className={`text-xs capitalize ${STATUS_CLASS[status] ?? ""}`} variant={STATUS_CLASS[status] ? "outline" : "secondary"}>{status}</Badge>;
}

function MismatchBadge({ row }: { row: KorbaRow }) {
  const mismatch = priceMismatch(row);
  if (!mismatch) return null;
  return (
    <Badge
      variant="outline"
      className={`gap-1 text-xs ${mismatch.severe ? "border-red-500/40 bg-red-500/15 text-red-400" : "border-amber-500/40 bg-amber-500/15 text-amber-400"}`}
      title={`Package code says ${money(mismatch.codePrice)} but ${money(row.amount)} was charged`}
    >
      <AlertTriangle className="h-3 w-3" /> Price mismatch ({money(mismatch.codePrice)})
    </Badge>
  );
}

function OwnerBadge({ type }: { type: string | null }) {
  if (!type) return null;
  return <Badge variant="outline" className={`text-[10px] ${OWNER_CLASS[type] ?? ""}`}>{OWNER_LABEL[type] ?? type}</Badge>;
}

function CopyId({ value }: { value: string | null }) {
  const { toast } = useToast();
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <span className="max-w-[140px] truncate font-mono text-xs" title={value}>{value}</span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6 shrink-0"
        aria-label="Copy transaction ID"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            toast({ title: "Copied", description: value });
          } catch {
            toast({ title: "Could not copy", variant: "destructive" });
          }
        }}
      >
        <Copy className="h-3 w-3" />
      </Button>
    </span>
  );
}

function productLabel(row: KorbaRow) {
  return `${row.product_type}${row.network_code ? ` · ${row.network_code}` : ""}`;
}

type LiveStatus = { loading: boolean; error: string | null; data: any | null };

function pick(data: any, ...keys: string[]) {
  for (const source of [data, data?.data, data?.result]) {
    if (!source || typeof source !== "object") continue;
    for (const key of keys) if (source[key] != null && source[key] !== "") return source[key];
  }
  return null;
}

function KorbaCheckDialog({ row, onClose }: { row: KorbaRow | null; onClose: () => void }) {
  const [live, setLive] = useState<LiveStatus>({ loading: false, error: null, data: null });

  const check = async (target: KorbaRow) => {
    setLive({ loading: true, error: null, data: null });
    const { data, error } = await supabase.functions.invoke("korba-gateway", {
      body: { operation: "status", transaction_id: target.transaction_id },
    });
    if (error) setLive({ loading: false, error: error.message || "Could not reach Korba", data: null });
    else setLive({ loading: false, error: null, data });
  };

  useEffect(() => {
    if (row?.transaction_id) void check(row);
    else setLive({ loading: false, error: null, data: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row?.id]);

  const status = pick(live.data, "status", "transaction_status");
  const message = pick(live.data, "message", "description", "error");
  const amount = pick(live.data, "amount");

  return (
    <Dialog open={!!row} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Korba live status</DialogTitle>
          <DialogDescription>Read-only check. Nothing is saved or changed in our records.</DialogDescription>
        </DialogHeader>
        {row && (
          <div className="space-y-3 text-sm">
            <div className="rounded-lg border p-3 space-y-1">
              <div className="flex justify-between gap-2"><span className="text-muted-foreground">Our record</span><StatusBadge status={row.status} /></div>
              <div className="flex justify-between gap-2"><span className="text-muted-foreground">Amount</span><span>{money(row.amount)}</span></div>
              <div className="flex justify-between gap-2"><span className="text-muted-foreground">Transaction</span><span className="max-w-[200px] truncate font-mono text-xs">{row.transaction_id ?? "—"}</span></div>
            </div>
            {!row.transaction_id ? (
              <p className="text-muted-foreground">This purchase has no transaction ID to check.</p>
            ) : live.loading ? (
              <p className="flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Asking Korba…</p>
            ) : live.error ? (
              <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-destructive">{live.error}</p>
            ) : live.data ? (
              <div className="space-y-2 rounded-lg border p-3">
                <div className="flex justify-between gap-2"><span className="text-muted-foreground">Korba status</span><span className="font-semibold capitalize">{status != null ? String(status) : "Unknown"}</span></div>
                <div className="flex justify-between gap-2"><span className="text-muted-foreground">Korba amount</span><span>{amount != null ? money(amount) : "—"}</span></div>
                <div><span className="text-muted-foreground">Message</span><p className="mt-0.5 break-words">{message != null ? String(message) : "—"}</p></div>
                <details className="text-xs text-muted-foreground">
                  <summary className="cursor-pointer">Full response</summary>
                  <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted p-2 text-[11px]">{JSON.stringify(live.data, null, 2)}</pre>
                </details>
              </div>
            ) : null}
            {row.transaction_id && (
              <Button variant="outline" size="sm" onClick={() => void check(row)} disabled={live.loading}>
                <RefreshCw className={`mr-1 h-3 w-3 ${live.loading ? "animate-spin" : ""}`} /> Check again
              </Button>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function AdminKorbaPurchases() {
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [product, setProduct] = useState("all");
  const [source, setSource] = useState("all");
  const [range, setRange] = useState<DateRange>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [page, setPage] = useState(1);
  const [checkRow, setCheckRow] = useState<KorbaRow | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const bounds = useMemo(() => dateBounds(range, customFrom, customTo), [range, customFrom, customTo]);
  // "Today / 7 / 30 days" are relative to now; re-key on the range, not on every render.
  const boundsKey = `${range}|${customFrom}|${customTo}`;

  const { data, isLoading, isFetching, error, refetch } = useQuery<KorbaResult>({
    queryKey: ["admin-korba-purchases", search, status, product, source, boundsKey, page],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc("admin_korba_purchases", {
        p_search: search || null,
        p_status: status === "all" ? null : status,
        p_product: product === "all" ? null : product,
        p_source: source === "all" ? null : source,
        p_from: bounds.from,
        p_to: bounds.to,
        p_limit: PAGE_SIZE,
        p_offset: (page - 1) * PAGE_SIZE,
      });
      if (error) throw new Error(error.message);
      const result = (data ?? {}) as Partial<KorbaResult>;
      return { total: Number(result.total ?? 0), total_amount: Number(result.total_amount ?? 0), rows: result.rows ?? [] };
    },
  });

  const rows = data?.rows ?? [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const firstShown = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, total);

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  const hasFilters = !!searchInput || status !== "all" || product !== "all" || source !== "all" || range !== "all";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">Korba Purchases</h2>
          <p className="text-sm text-muted-foreground">Every purchase sent through Korba, with seller, source and live status checks.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`mr-1 h-4 w-4 ${isFetching ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Total purchases</p>
          <p className="text-lg font-bold">{total.toLocaleString()}</p>
        </div>
        <div className="rounded-lg border bg-muted/30 px-3 py-2">
          <p className="text-xs text-muted-foreground">Total amount</p>
          <p className="text-lg font-bold">{money(data?.total_amount)}</p>
        </div>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search phone number, transaction ID, package code, or store/customer name"
          className="pl-9"
          aria-label="Search Korba purchases"
        />
        {isFetching && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <Select value={status} onValueChange={resetPage(setStatus)}>
          <SelectTrigger className="w-40" aria-label="Filter by status"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="failed">Failed</SelectItem>
            <SelectItem value="refunded">Refunded</SelectItem>
          </SelectContent>
        </Select>
        <Select value={product} onValueChange={resetPage(setProduct)}>
          <SelectTrigger className="w-40" aria-label="Filter by product"><SelectValue placeholder="Product" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Products</SelectItem>
            <SelectItem value="data">Data</SelectItem>
            <SelectItem value="airtime">Airtime</SelectItem>
            <SelectItem value="ecg">ECG</SelectItem>
            <SelectItem value="dstv">DStv</SelectItem>
            <SelectItem value="gotv">GOtv</SelectItem>
            <SelectItem value="subscription">Subscription</SelectItem>
          </SelectContent>
        </Select>
        <Select value={source} onValueChange={resetPage(setSource)}>
          <SelectTrigger className="w-40" aria-label="Filter by source"><SelectValue placeholder="Source" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="storefront">Storefront</SelectItem>
            <SelectItem value="dashboard">Dashboard</SelectItem>
            <SelectItem value="ussd">USSD</SelectItem>
          </SelectContent>
        </Select>
        <Select value={range} onValueChange={resetPage((value: string) => setRange(value as DateRange))}>
          <SelectTrigger className="w-40" aria-label="Filter by date"><SelectValue placeholder="Date" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Time</SelectItem>
            <SelectItem value="today">Today</SelectItem>
            <SelectItem value="7d">Last 7 days</SelectItem>
            <SelectItem value="30d">Last 30 days</SelectItem>
            <SelectItem value="custom">Custom range</SelectItem>
          </SelectContent>
        </Select>
        {range === "custom" && (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium" htmlFor="korba-from">From</label>
              <input id="korba-from" type="date" value={customFrom} onChange={(e) => { setCustomFrom(e.target.value); setPage(1); }} className="rounded-md border border-input bg-background px-2 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium" htmlFor="korba-to">To</label>
              <input id="korba-to" type="date" value={customTo} onChange={(e) => { setCustomTo(e.target.value); setPage(1); }} className="rounded-md border border-input bg-background px-2 py-2 text-sm" />
            </div>
          </>
        )}
        {hasFilters && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setSearchInput("");
              setSearch("");
              setStatus("all");
              setProduct("all");
              setSource("all");
              setRange("all");
              setCustomFrom("");
              setCustomTo("");
              setPage(1);
            }}
          >
            Clear Filters
          </Button>
        )}
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
          {(error as Error).message.includes("Not allowed") ? "Only admins can view Korba purchases." : `Could not load Korba purchases: ${(error as Error).message}`}
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Showing {firstShown} - {lastShown} of {total.toLocaleString()} purchases</p>

          {isLoading ? (
            <div className="space-y-3">{[...Array(5)].map((_, i) => <div key={i} className="h-12 animate-pulse rounded bg-muted" />)}</div>
          ) : (
            <>
              <Card className="hidden border-border md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date & Time</TableHead>
                      <TableHead>Product</TableHead>
                      <TableHead>Package</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Amount</TableHead>
                      <TableHead>Seller</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Transaction ID</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.length === 0 ? (
                      <TableRow><TableCell colSpan={10} className="py-8 text-center text-muted-foreground">No Korba purchases match these filters.</TableCell></TableRow>
                    ) : rows.map((row) => {
                      const mismatch = priceMismatch(row);
                      return (
                        <TableRow key={row.id} className={mismatch ? (mismatch.severe ? "bg-red-500/10" : "bg-amber-500/10") : ""}>
                          <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{new Date(row.created_at).toLocaleString()}</TableCell>
                          <TableCell className="whitespace-nowrap text-sm capitalize">{productLabel(row)}</TableCell>
                          <TableCell className="max-w-[200px] text-xs">
                            <span className="block break-all font-mono">{row.package_code ?? "—"}</span>
                            <span className="mt-1 block"><MismatchBadge row={row} /></span>
                          </TableCell>
                          <TableCell className="font-medium">{row.customer_number ?? "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">{money(row.amount)}</TableCell>
                          <TableCell>
                            <div className="flex flex-col items-start gap-1">
                              <span className="max-w-[160px] truncate text-sm" title={row.owner_email ?? undefined}>{row.owner_name ?? "—"}</span>
                              <OwnerBadge type={row.wallet_owner_type} />
                            </div>
                          </TableCell>
                          <TableCell><Badge variant="outline" className="text-xs">{SOURCE_LABEL[row.source] ?? row.source}</Badge></TableCell>
                          <TableCell><StatusBadge status={row.status} /></TableCell>
                          <TableCell><CopyId value={row.transaction_id} /></TableCell>
                          <TableCell>
                            <Button size="sm" variant="outline" onClick={() => setCheckRow(row)} disabled={!row.transaction_id}>Check with Korba</Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Card>

              <div className="space-y-3 md:hidden">
                {rows.length === 0 ? (
                  <p className="rounded-lg border p-6 text-center text-sm text-muted-foreground">No Korba purchases match these filters.</p>
                ) : rows.map((row) => {
                  const mismatch = priceMismatch(row);
                  return (
                    <Card key={row.id} className={`space-y-2 p-3 ${mismatch ? (mismatch.severe ? "border-red-500/40 bg-red-500/10" : "border-amber-500/40 bg-amber-500/10") : ""}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold capitalize">{productLabel(row)}</p>
                          <p className="text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString()}</p>
                        </div>
                        <StatusBadge status={row.status} />
                      </div>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="font-medium">{row.customer_number ?? "—"}</span>
                        <span className="font-bold">{money(row.amount)}</span>
                      </div>
                      {row.package_code && <p className="break-all font-mono text-xs text-muted-foreground">{row.package_code}</p>}
                      <MismatchBadge row={row} />
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="truncate">{row.owner_name ?? "—"}</span>
                        <OwnerBadge type={row.wallet_owner_type} />
                        <Badge variant="outline" className="text-xs">{SOURCE_LABEL[row.source] ?? row.source}</Badge>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <CopyId value={row.transaction_id} />
                        <Button size="sm" variant="outline" onClick={() => setCheckRow(row)} disabled={!row.transaction_id}>Check with Korba</Button>
                      </div>
                    </Card>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-2">
                <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1 || isFetching}>
                  <ChevronLeft className="mr-1 h-4 w-4" /> Previous
                </Button>
                <span className="text-sm text-muted-foreground">Page {page} of {totalPages}</span>
                <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages || isFetching}>
                  Next <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </>
          )}
        </>
      )}

      <KorbaCheckDialog row={checkRow} onClose={() => setCheckRow(null)} />
    </div>
  );
}
