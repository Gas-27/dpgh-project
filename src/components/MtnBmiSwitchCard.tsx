import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { fetchMtnBmiEnabled, saveMtnBmiEnabled } from "@/lib/mtnBmi";

export default function MtnBmiSwitchCard() {
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchMtnBmiEnabled(true).then((value) => {
      if (!alive) return;
      setEnabled(value);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const onToggle = async (next: boolean) => {
    setSaving(true);
    const { error } = await saveMtnBmiEnabled(next);
    setSaving(false);
    if (error) {
      toast({ title: "Could not update MTN BMI", description: error.message, variant: "destructive" });
      return;
    }
    setEnabled(next);
    toast({ title: next ? "MTN BMI is now visible" : "MTN BMI is now hidden" });
  };

  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4">
      <div className="space-y-1">
        <Label htmlFor="mtn-bmi-switch" className="text-base font-semibold">Show MTN BMI on the site</Label>
        <p className="text-sm text-muted-foreground">
          When off, MTN BMI is hidden everywhere: packages page, dashboards, agent/subagent/sub-subagent price pages and every store front.
        </p>
      </div>
      <Switch id="mtn-bmi-switch" checked={enabled} disabled={loading || saving} onCheckedChange={onToggle} />
    </div>
  );
}
