import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Loader2, Send } from "lucide-react";

type Provider = "moolre" | "txtconnect";

const PROVIDER_LABELS: Record<Provider, string> = { moolre: "Moolre", txtconnect: "TxtConnect" };
const ALWAYS_TXTCONNECT = ["BUYNOW", "EVENT WAVES", "GAMEHUB"];

export default function SmsProviderCard() {
  const { toast } = useToast();
  const [rowId, setRowId] = useState<string | null>(null);
  const [saved, setSaved] = useState<Provider>("moolre");
  const [choice, setChoice] = useState<Provider>("moolre");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await (supabase as any).from("admin_app_settings").select("id, sms_provider").limit(1).maybeSingle();
    if (error) {
      toast({ title: "Could not load SMS provider", description: error.message, variant: "destructive" });
    } else if (data) {
      const current: Provider = data.sms_provider === "txtconnect" ? "txtconnect" : "moolre";
      setRowId(data.id);
      setSaved(current);
      setChoice(current);
    }
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    if (!rowId) return;
    setSaving(true);
    const { error } = await (supabase as any).from("app_settings").update({ sms_provider: choice }).eq("id", rowId);
    setSaving(false);
    if (error) {
      toast({ title: "Could not save SMS provider", description: error.message, variant: "destructive" });
      return;
    }
    setSaved(choice);
    toast({ title: "SMS provider saved", description: `SMS will now be sent through ${PROVIDER_LABELS[choice]}.` });
  };

  return (
    <Card className="border-border">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Send className="h-5 w-5 text-primary" /> SMS provider</CardTitle>
        <CardDescription>Choose which gateway delivers SMS.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="w-full space-y-2 sm:max-w-xs">
            <Label htmlFor="sms-provider-select">Provider</Label>
            <Select value={choice} onValueChange={(value) => setChoice(value as Provider)} disabled={loading}>
              <SelectTrigger id="sms-provider-select"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="moolre">Moolre</SelectItem>
                <SelectItem value="txtconnect">TxtConnect</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button onClick={() => void save()} disabled={saving || loading || !rowId || choice === saved}>
            {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Save
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          These sender IDs always send through TxtConnect, whichever provider is selected: {ALWAYS_TXTCONNECT.join(", ")}.
        </p>
      </CardContent>
    </Card>
  );
}
