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
import { USSD_CODES_QUERY_KEY, USSD_PAGE_KEYS, dialString } from "@/hooks/useUssdCodes";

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
  show_on: string[];
  sort_order: number;
}

const db = supabase as any;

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
    show_on: r.show_on ?? [],
    sort_order: r.sort_order ?? 0,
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
        show_on: [],
        sort_order: nextOrder,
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
      append_access_code: row.append_access_code,
      show_on: row.show_on,
      sort_order: row.sort_order,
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
                <label className="flex items-center justify-between gap-3 rounded-md border border-border p-3 text-sm">
                  Add store access code on store pages
                  <Switch checked={row.append_access_code} onCheckedChange={(v) => patch(row.id, { append_access_code: v })} />
                </label>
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
                    {row.code ? dialString({ code: row.code, append_access_code: true }, "123") : "-"}
                  </span>
                  {!row.append_access_code && <span className="text-muted-foreground"> (not used: access code is switched off)</span>}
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
