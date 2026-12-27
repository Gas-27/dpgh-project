import { useRef, useState } from "react";
import { Download, Loader2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";

const STATUSES = ["pending", "processing", "waiting", "in-queue", "processed", "completed", "delivered", "failed"];
const TARGET_STATUSES = STATUSES.filter((s) => s !== "failed");
const NON_FINAL = ["pending", "processing", "waiting", "in-queue"];
const NETWORKS = [
  ["all", "All networks"], ["mtn", "MTN"], ["mtn_express", "MTN Express"], ["telecel", "Telecel"],
  ["airteltigo", "AirtelTigo"], ["mtn_special", "MTN Special"], ["mtn_instant", "MTN Instant"], ["telecel_special", "Telecel Special"],
] as const;

type Summary = Record<string, number>;
type PreviewRow = { phone: string; matchCount: number; statuses: string[] };
type ApiResult = { summary: Summary; invalid: string[]; notFound: string[]; rows?: PreviewRow[]; rowsTruncated?: boolean; failedIds?: string[] };

const extractTokens = (text: string) => text.split(/[\s,;]+/).map((t) => t.trim()).filter((t) => /\d/.test(t));

const downloadList = (name: string, lines: string[]) => {
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/plain" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

export default function BulkStatusUpdate() {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [targetStatus, setTargetStatus] = useState("processed");
  const [fromStatuses, setFromStatuses] = useState<string[]>(NON_FINAL);
  const [network, setNetwork] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [mode, setMode] = useState<"all" | "latest" | "oldest">("all");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ApiResult | null>(null);
  const [result, setResult] = useState<ApiResult | null>(null);

  const call = async (action: "preview" | "apply") => {
    const numbers = extractTokens(text);
    if (!numbers.length) { toast({ title: "Add phone numbers", description: "Paste numbers or upload a file first.", variant: "destructive" }); return null; }
    if (!fromStatuses.length) { toast({ title: "Pick at least one current status", variant: "destructive" }); return null; }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { toast({ title: "Session expired", description: "Please sign in again.", variant: "destructive" }); return null; }
    setBusy(true);
    try {
      const res = await fetch("/api/admin-bulk-order-status", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({
          action, numbers, targetStatus, mode,
          filters: { statuses: fromStatuses, network, from: from ? `${from}T00:00:00.000Z` : null, to: to ? `${to}T23:59:59.999Z` : null },
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || "Request failed");
      return json as ApiResult;
    } catch (e) {
      toast({ title: "Bulk update error", description: e instanceof Error ? e.message : "Request failed", variant: "destructive" });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const runPreview = async () => { setResult(null); const r = await call("preview"); if (r) setPreview(r); };
  const runApply = async () => { const r = await call("apply"); if (r) { setResult(r); setPreview(null); } };

  const onFile = async (file?: File) => {
    if (!file) return;
    if (/\.xlsx?$/i.test(file.name)) { toast({ title: "Excel files are not supported", description: "Save the sheet as .csv, or paste the numbers into the box.", variant: "destructive" }); return; }
    if (!/\.(csv|txt)$/i.test(file.name)) { toast({ title: "Unsupported file", description: "Upload a .csv or .txt file.", variant: "destructive" }); return; }
    const content = await file.text();
    setText((prev) => `${prev}${prev ? "\n" : ""}${content}`);
    setPreview(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const toggleStatus = (s: string) => setFromStatuses((cur) => cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s]);

  return (
    <Card className="border-border">
      <CardHeader>
        <CardTitle>Bulk Status Update</CardTitle>
        <p className="text-sm text-muted-foreground">Paste phone numbers or upload a .csv/.txt file, preview the matching orders, then confirm.</p>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-2">
          <Label htmlFor="bulk-numbers">Phone numbers</Label>
          <Textarea id="bulk-numbers" rows={6} value={text} onChange={(e) => { setText(e.target.value); setPreview(null); }} placeholder="0241234567, 233201234567 ..." />
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept=".csv,.txt" className="sr-only" id="bulk-file" onChange={(e) => onFile(e.target.files?.[0])} />
            <Button type="button" variant="outline" size="sm" onClick={() => fileRef.current?.click()}><Upload className="mr-2 h-4 w-4" />Upload .csv / .txt</Button>
            <span className="text-xs text-muted-foreground">{extractTokens(text).length} entries detected</span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2"><Label>New status</Label>
            <Select value={targetStatus} onValueChange={(v) => { setTargetStatus(v); setPreview(null); }}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{TARGET_STATUSES.map((s) => <SelectItem key={s} value={s}>{s === "processed" ? "Processed" : s}</SelectItem>)}</SelectContent></Select>
            <p className="text-xs text-muted-foreground">Failed/refunded are not available here because they trigger refunds; use Bulk order delivery status.</p></div>
          <div className="space-y-2"><Label>Network</Label>
            <Select value={network} onValueChange={(v) => { setNetwork(v); setPreview(null); }}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{NETWORKS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-2"><Label>If a number has several orders</Label>
            <Select value={mode} onValueChange={(v) => { setMode(v as typeof mode); setPreview(null); }}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Update all matching orders</SelectItem>
                <SelectItem value="latest">Update only the latest order</SelectItem>
                <SelectItem value="oldest">Update only the oldest order</SelectItem>
              </SelectContent></Select></div>
          <div className="space-y-2"><Label htmlFor="bulk-from">From date</Label><Input id="bulk-from" type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPreview(null); }} /></div>
          <div className="space-y-2"><Label htmlFor="bulk-to">To date</Label><Input id="bulk-to" type="date" value={to} onChange={(e) => { setTo(e.target.value); setPreview(null); }} /></div>
        </div>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Only orders currently</legend>
          <div className="flex flex-wrap gap-2">
            {TARGET_STATUSES.map((s) => (
              <Button key={s} type="button" size="sm" variant={fromStatuses.includes(s) ? "default" : "outline"} aria-pressed={fromStatuses.includes(s)} onClick={() => { toggleStatus(s); setPreview(null); }}>{s}</Button>
            ))}
          </div>
        </fieldset>

        <Button onClick={runPreview} disabled={busy}>{busy && !preview ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Preview matches</Button>

        {preview && (
          <div className="space-y-3 rounded-lg border border-border p-3">
            <dl className="grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              {[["Matched numbers", preview.summary.matchedNumbers], ["Not found", preview.summary.notFound], ["Invalid", preview.summary.invalid], ["Duplicates removed", preview.summary.duplicatesRemoved], ["Orders to change", preview.summary.ordersToChange]].map(([k, v]) => (
                <div key={String(k)}><dt className="text-muted-foreground">{k}</dt><dd className="text-lg font-semibold">{v}</dd></div>
              ))}
            </dl>
            <div className="max-h-64 overflow-auto text-sm">
              <table className="w-full">
                <thead><tr className="text-left text-muted-foreground"><th className="py-1">Number</th><th>Orders</th><th>Current statuses</th></tr></thead>
                <tbody>
                  {(preview.rows || []).map((r) => <tr key={r.phone} className="border-t border-border"><td className="py-1">{r.phone}</td><td>{r.matchCount}</td><td>{r.statuses.join(", ")}</td></tr>)}
                  {preview.notFound.slice(0, 200).map((n) => <tr key={`nf-${n}`} className="border-t border-border text-muted-foreground"><td className="py-1">{n}</td><td>0</td><td>not found</td></tr>)}
                </tbody>
              </table>
              {preview.rowsTruncated && <p className="pt-2 text-xs text-muted-foreground">Showing the first 500 matches; all will be updated.</p>}
            </div>
            <Button onClick={runApply} disabled={busy || !preview.summary.ordersToChange}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}Confirm: set {preview.summary.ordersToChange} order(s) to {targetStatus}
            </Button>
          </div>
        )}

        {result && (
          <div className="space-y-2 rounded-lg border border-border p-3 text-sm" role="status">
            <p className="font-medium">Done: {result.summary.updated} updated, {result.summary.skipped} skipped (already {targetStatus}), {result.summary.failed} failed.</p>
            <div className="flex flex-wrap gap-2">
              {result.notFound.length > 0 && <Button size="sm" variant="outline" onClick={() => downloadList("not-found-numbers.txt", result.notFound)}><Download className="mr-2 h-4 w-4" />Not found ({result.notFound.length})</Button>}
              {result.invalid.length > 0 && <Button size="sm" variant="outline" onClick={() => downloadList("invalid-numbers.txt", result.invalid)}><Download className="mr-2 h-4 w-4" />Invalid ({result.invalid.length})</Button>}
              {(result.failedIds?.length ?? 0) > 0 && <Button size="sm" variant="outline" onClick={() => downloadList("failed-order-ids.txt", result.failedIds!)}><Download className="mr-2 h-4 w-4" />Failed ({result.failedIds!.length})</Button>}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
