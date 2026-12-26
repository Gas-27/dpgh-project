import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { AdminUssdNetworkVisibility } from "@/components/AdminUssdNetworkVisibility";
import { USSD_CODES_QUERY_KEY, USSD_PAGE_KEYS, accessMode, dialString, type AccessCodeDisplay } from "@/hooks/useUssdCodes";

const CODE_PATTERN = /^\*[0-9*]+#$/;

interface Row {
  id: string;
  isNew: boolean;
  code: string;
  label: string;
  how_it_works: string;
  enabled: boolean;
  is_primary: boolean;
  append_access_code: boolean;
  access_code_display: AccessCodeDisplay;
  show_on: string[];
  sort_order: number;
  new_callers_eventwaves: boolean;
  new_callers_ew_start: string | null;
  new_callers_ew_end: string | null;
}

const db = supabase as any;

const toHm = (v: unknown): string | null => (typeof v === "string" && v.length >= 5 ? v.slice(0, 5) : null);

const minutesOf = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
};

// Ghana time is UTC+0 year-round.
function newCallerStatus(row: Row, now: Date): string {
  if (!row.new_callers_eventwaves) return "Now: new callers see the data page";
  const { new_callers_ew_start: start, new_callers_ew_end: end } = row;
  if (!start || !end || start === end) return "Now: new callers see EventWaves";
  const cur = now.getUTCHours() * 60 + now.getUTCMinutes();
  const s = minutesOf(start);
  const e = minutesOf(end);
  const inWindow = s < e ? cur >= s && cur < e : cur >= s || cur < e;
  return inWindow ? "Now: new callers see EventWaves" : "Now: new callers see the data page";
}

function fromDb(r: any): Row {
  return {
    id: r.id,
    isNew: false,
    code: r.code ?? "",
    label: r.label ?? "",
    how_it_works: r.how_it_works ?? "",
    enabled: !!r.enabled,
    is_primary: !!r.is_primary,
    append_access_code: !!r.append_access_code,
    access_code_display: accessMode({ append_access_code: !!r.append_access_code, access_code_display: r.access_code_display }),
    show_on: r.show_on ?? [],
    sort_order: r.sort_order ?? 0,
    new_callers_eventwaves: r.new_callers_eventwaves !== false,
    new_callers_ew_start: toHm(r.new_callers_ew_start),
    new_callers_ew_end: toHm(r.new_callers_ew_end),
  };
}

export function AdminUssdControl() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await db.from("ussd_codes").select("*").order("sort_order", { ascending: true });
    if (error) {
      toast({ title: "Could not load USSD codes", description: error.message, variant: "destructive" });
    } else {
      setRows((data ?? []).map(fromDb));
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const refreshPublic = () => queryClient.invalidateQueries({ queryKey: USSD_CODES_QUERY_KEY });

  const patch = (id: string, changes: Partial<Row>) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...changes } : r)));

  const toggleShowOn = (row: Row, key: string, checked: boolean) =>
    patch(row.id, { show_on: checked ? Array.from(new Set([...row.show_on, key])) : row.show_on.filter((k) => k !== key) });

  const addRow = () => {
    const nextOrder = rows.reduce((m, r) => Math.max(m, r.sort_order), 0) + 10;
    setRows((prev) => [
      ...prev,
      {
        id: `new-${Date.now()}`,
        isNew: true,
        code: "",
        label: "",
        how_it_works: "",
        enabled: false,
        is_primary: false,
        append_access_code: false,
        access_code_display: "none",
        show_on: [],
        sort_order: nextOrder,
        new_callers_eventwaves: true,
        new_callers_ew_start: null,
        new_callers_ew_end: null,
      },
    ]);
  };

  const save = async (row: Row) => {
    const code = row.code.trim();
    if (!CODE_PATTERN.test(code)) {
      toast({ title: "Invalid USSD code", description: "Use a format like *426*49# (starts with *, ends with #).", variant: "destructive" });
      return;
    }
    if (row.is_primary && !row.enabled) {
      toast({ title: "Cannot save", description: "The main USSD code must be switched on.", variant: "destructive" });
      return;
    }
    setBusyId(row.id);
    const payload = {
      code,
      label: row.label.trim() || null,
      how_it_works: row.how_it_works.trim() || null,
      enabled: row.enabled,
      is_primary: row.is_primary,
      access_code_display: row.access_code_display,
      append_access_code: row.access_code_display === "inline",
      show_on: row.show_on,
      sort_order: row.sort_order,
      new_callers_eventwaves: row.new_callers_eventwaves,
      new_callers_ew_start: row.new_callers_eventwaves ? row.new_callers_ew_start || null : null,
      new_callers_ew_end: row.new_callers_eventwaves ? row.new_callers_ew_end || null : null,
    };
    const { error } = row.isNew
      ? await db.from("ussd_codes").insert(payload)
      : await db.from("ussd_codes").update(payload).eq("id", row.id);
    setBusyId(null);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Saved", description: `${code} saved.` });
    await load();
    void refreshPublic();
  };

  const remove = async (row: Row) => {
    if (row.isNew) {
      setRows((prev) => prev.filter((r) => r.id !== row.id));
      return;
    }
    if (row.is_primary) {
      toast({ title: "Cannot delete the main code", description: "Choose another code as the main code first, then delete this one.", variant: "destructive" });
      return;
    }
    if (!window.confirm(`Delete ${row.code}? This cannot be undone.`)) return;
    setBusyId(row.id);
    const { error } = await db.from("ussd_codes").delete().eq("id", row.id);
    setBusyId(null);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Deleted", description: `${row.code} removed.` });
    await load();
    void refreshPublic();
  };

  const move = async (index: number, direction: -1 | 1) => {
    const a = rows[index];
    const b = rows[index + direction];
    if (!a || !b || a.isNew || b.isNew) return;
    setBusyId(a.id);
    const [r1, r2] = await Promise.all([
      db.from("ussd_codes").update({ sort_order: b.sort_order }).eq("id", a.id),
      db.from("ussd_codes").update({ sort_order: a.sort_order }).eq("id", b.id),
    ]);
    setBusyId(null);
    const error = r1.error || r2.error;
    if (error) {
      toast({ title: "Reorder failed", description: error.message, variant: "destructive" });
    }
    await load();
    void refreshPublic();
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-6 text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading USSD codes...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold text-foreground">USSD Control</h2>
          <p className="text-sm text-muted-foreground">
            Choose which USSD codes appear on each page. The main code is also used in SMS messages and flyers.
          </p>
        </div>
        <Button onClick={addRow}><Plus className="mr-2 h-4 w-4" /> Add USSD code</Button>
      </div>

      <AdminUssdNetworkVisibility />

      {rows.map((row, index) => {
        const busy = busyId === row.id;
        return (
          <Card key={row.id} className="border-border">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
              <CardTitle className="flex items-center gap-2 text-base font-mono">
                {row.code || "New code"}
                {row.is_primary && <Badge>Main</Badge>}
                {!row.enabled && <Badge variant="outline">Off</Badge>}
              </CardTitle>
              <div className="flex items-center gap-1">
                <Button size="icon" variant="outline" aria-label="Move up" disabled={index === 0 || row.isNew || busy} onClick={() => move(index, -1)}>
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="outline" aria-label="Move down" disabled={index === rows.length - 1 || row.isNew || busy} onClick={() => move(index, 1)}>
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button size="icon" variant="outline" aria-label="Delete code" disabled={busy} onClick={() => remove(row)}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor={`code-${row.id}`}>USSD code</Label>
                  <Input id={`code-${row.id}`} value={row.code} placeholder="*426*49#" className="font-mono" onChange={(e) => patch(row.id, { code: e.target.value.trim() })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor={`label-${row.id}`}>Title</Label>
                  <Input id={`label-${row.id}`} value={row.label} placeholder="Buy data without internet" onChange={(e) => patch(row.id, { label: e.target.value })} />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor={`how-${row.id}`}>How it works</Label>
                <Textarea id={`how-${row.id}`} rows={3} value={row.how_it_works} onChange={(e) => patch(row.id, { how_it_works: e.target.value })} />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm">
                  On / Off
                  <Switch checked={row.enabled} onCheckedChange={(v) => patch(row.id, { enabled: v })} />
                </label>
                <div className="space-y-2 rounded-md border border-border p-3 text-sm">
                  <Label htmlFor={`access-display-${row.id}`}>Access code display (store pages)</Label>
                  <select
                    id={`access-display-${row.id}`}
                    value={row.access_code_display}
                    onChange={(e) => patch(row.id, { access_code_display: e.target.value as AccessCodeDisplay })}
                    className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                  >
                    <option value="inline">Access code inside the code (*800*29*2407#)</option>
                    <option value="separate">Access code shown separately (*426*49# then access code)</option>
                    <option value="none">No access code</option>
                  </select>
                </div>
                <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-border p-3 text-sm">
                  Main code (used in SMS)
                  <input
                    type="radio"
                    name="ussd-primary"
                    className="h-4 w-4 accent-primary"
                    checked={row.is_primary}
                    onChange={() => setRows((prev) => prev.map((r) => ({ ...r, is_primary: r.id === row.id })))}
                  />
                </label>
              </div>

              <div className="space-y-3 rounded-md border border-border p-3">
                <label className="flex items-center justify-between gap-3 text-sm font-medium">
                  New callers see EventWaves
                  <Switch checked={row.new_callers_eventwaves} onCheckedChange={(v) => patch(row.id, { new_callers_eventwaves: v })} />
                </label>
                <p className="text-xs text-muted-foreground">
                  ON: numbers that have never bought from us get the EventWaves menu when they dial the code. OFF: they get the data page (Enter access code).
                </p>
                {row.new_callers_eventwaves && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-end gap-3">
                      <div className="space-y-1">
                        <Label htmlFor={`ew-start-${row.id}`}>From</Label>
                        <Input
                          id={`ew-start-${row.id}`}
                          type="time"
                          value={row.new_callers_ew_start ?? ""}
                          onChange={(e) => patch(row.id, { new_callers_ew_start: e.target.value || null })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor={`ew-end-${row.id}`}>To</Label>
                        <Input
                          id={`ew-end-${row.id}`}
                          type="time"
                          value={row.new_callers_ew_end ?? ""}
                          onChange={(e) => patch(row.id, { new_callers_ew_end: e.target.value || null })}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => patch(row.id, { new_callers_ew_start: null, new_callers_ew_end: null })}
                      >
                        Clear (all day)
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Leave empty for all day. When set, EventWaves only shows to new callers between these times every day; outside them new callers get the data page. If To is earlier than From, it runs past midnight.
                    </p>
                  </div>
                )}
                <p className="text-sm font-medium text-foreground">{newCallerStatus(row, new Date())}</p>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>Show on</Label>
                  <div className="flex gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={() => patch(row.id, { show_on: USSD_PAGE_KEYS.map((p) => p.key) })}>Select all</Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => patch(row.id, { show_on: [] })}>Clear</Button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {USSD_PAGE_KEYS.map((p) => (
                    <label key={p.key} className="flex cursor-pointer items-center gap-2 rounded-md border border-border p-2 text-sm">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-primary"
                        checked={row.show_on.includes(p.key)}
                        onChange={(e) => toggleShowOn(row, p.key, e.target.checked)}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="rounded-md bg-muted p-3 text-sm">
                <p className="mb-1 text-xs uppercase tracking-wide text-muted-foreground">Preview</p>
                <p>
                  Plain: <span className="font-mono font-semibold">{row.code || "-"}</span>
                </p>
                <p>
                  With access code:{" "}
                  <span className="font-mono font-semibold">
                    {row.code ? dialString({ code: row.code, append_access_code: row.access_code_display === "inline", access_code_display: row.access_code_display }, "123") : "-"}
                  </span>
                  {row.access_code_display === "separate" && <span className="text-muted-foreground"> then "Access code: 123" shown separately</span>}
                  {row.access_code_display === "none" && <span className="text-muted-foreground"> (access code is not shown)</span>}
                </p>
              </div>

              <div className="flex justify-end">
                <Button onClick={() => save(row)} disabled={busy}>
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  Save
                </Button>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
