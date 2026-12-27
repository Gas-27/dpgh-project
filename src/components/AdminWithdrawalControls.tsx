import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import {
  DEFAULT_PAUSE_MESSAGE,
  WITHDRAWAL_ROLES,
  emptyControls,
  fetchWithdrawalControls,
  saveWithdrawalControls,
  type WithdrawalControls,
  type WithdrawalControlsPayload,
  type WithdrawalRole,
} from "@/lib/withdrawalControls";

const QUERY_KEY = ["withdrawal-controls"];
const MAX_ALLOWED_AMOUNT = 1_000_000;

type LimitInput = { min: string; max: string };
type LimitInputs = Record<WithdrawalRole, LimitInput>;
type LimitErrors = Partial<Record<WithdrawalRole, string>>;

function toLimitInputs(controls: WithdrawalControls): LimitInputs {
  const input = (role: WithdrawalRole): LimitInput => ({
    min: String(controls[role].min_amount),
    max: controls[role].max_amount === null ? "" : String(controls[role].max_amount),
  });
  return { agent: input("agent"), subagent: input("subagent"), sub_subagent: input("sub_subagent") };
}

type ParsedLimit = { min: number; max: number | null };

function parseLimit(input: LimitInput): { value?: ParsedLimit; error?: string } {
  if (input.min.trim() === "") return { error: "Enter a minimum withdrawal." };
  const min = Number(input.min);
  if (!Number.isFinite(min) || min < 1) return { error: "The minimum must be at least GHS 1." };
  if (min > MAX_ALLOWED_AMOUNT) return { error: "The minimum cannot be above GHS 1,000,000." };
  if (input.max.trim() === "") return { value: { min, max: null } };
  const max = Number(input.max);
  if (!Number.isFinite(max)) return { error: "Enter a valid maximum, or leave it empty for no maximum." };
  if (max < min) return { error: "The maximum cannot be lower than the minimum." };
  if (max > MAX_ALLOWED_AMOUNT) return { error: "The maximum cannot be above GHS 1,000,000." };
  return { value: { min, max } };
}

export default function AdminWithdrawalControls() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: saved, isLoading, error } = useQuery({ queryKey: QUERY_KEY, queryFn: fetchWithdrawalControls });
  const [draft, setDraft] = useState<WithdrawalControls>(emptyControls());
  const [limits, setLimits] = useState<LimitInputs>(() => toLimitInputs(emptyControls()));
  const [limitErrors, setLimitErrors] = useState<LimitErrors>({});
  const initialised = useRef(false);

  useEffect(() => {
    if (saved && !initialised.current) {
      initialised.current = true;
      setDraft(saved);
      setLimits(toLimitInputs(saved));
    }
  }, [saved]);

  // Saves only paused and message. Limits are left out, so the server keeps the saved values.
  const savePause = useMutation({
    mutationFn: () => {
      const payload = {} as WithdrawalControlsPayload;
      for (const { role } of WITHDRAWAL_ROLES) payload[role] = { paused: draft[role].paused, message: draft[role].message };
      return saveWithdrawalControls(payload);
    },
    onSuccess: (result) => {
      queryClient.setQueryData(QUERY_KEY, result);
      setDraft((prev) => {
        const next = { ...prev };
        for (const { role } of WITHDRAWAL_ROLES) next[role] = { ...prev[role], paused: result[role].paused, message: result[role].message };
        return next;
      });
      toast({ title: "Withdrawal settings saved" });
    },
    onError: (err: Error) => toast({ title: "Could not save", description: err.message, variant: "destructive" }),
  });

  // Saves only the limits. Paused and message are sent as last saved, never from unsaved edits.
  const saveLimits = useMutation({
    mutationFn: (parsed: Record<WithdrawalRole, ParsedLimit>) => {
      if (!saved) throw new Error("Settings have not loaded yet.");
      const payload = {} as WithdrawalControlsPayload;
      for (const { role } of WITHDRAWAL_ROLES) {
        payload[role] = {
          paused: saved[role].paused,
          message: saved[role].message,
          min_amount: parsed[role].min,
          max_amount: parsed[role].max,
        };
      }
      return saveWithdrawalControls(payload);
    },
    onSuccess: (result) => {
      queryClient.setQueryData(QUERY_KEY, result);
      setLimits(toLimitInputs(result));
      setLimitErrors({});
      toast({ title: "Withdrawal limits saved" });
    },
    onError: (err: Error) => toast({ title: "Could not save limits", description: err.message, variant: "destructive" }),
  });

  const update = (role: WithdrawalRole, patch: Partial<WithdrawalControls[WithdrawalRole]>) =>
    setDraft((prev) => ({ ...prev, [role]: { ...prev[role], ...patch } }));

  const updateLimit = (role: WithdrawalRole, patch: Partial<LimitInput>) =>
    setLimits((prev) => ({ ...prev, [role]: { ...prev[role], ...patch } }));

  const setAll = (paused: boolean) =>
    setDraft((prev) => ({
      agent: { ...prev.agent, paused },
      subagent: { ...prev.subagent, paused },
      sub_subagent: { ...prev.sub_subagent, paused },
    }));

  const copyAgentLimits = () => {
    setLimits((prev) => ({ agent: prev.agent, subagent: { ...prev.agent }, sub_subagent: { ...prev.agent } }));
    setLimitErrors({});
  };

  const handleSaveLimits = () => {
    const parsed = {} as Record<WithdrawalRole, ParsedLimit>;
    const errors: LimitErrors = {};
    for (const { role } of WITHDRAWAL_ROLES) {
      const result = parseLimit(limits[role]);
      if (result.value) parsed[role] = result.value;
      else errors[role] = result.error;
    }
    setLimitErrors(errors);
    if (Object.keys(errors).length > 0) return;
    saveLimits.mutate(parsed);
  };

  const allPaused = WITHDRAWAL_ROLES.every(({ role }) => draft[role].paused);
  const busy = savePause.isPending || saveLimits.isPending;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Withdrawal controls</CardTitle>
        <CardDescription>
          Pause withdrawals for a group. While paused, no payout can be created and the message you write is shown when they try to withdraw.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {isLoading ? <p className="text-sm text-muted-foreground">Loading...</p> : null}
        {error ? (
          <p className="text-sm text-destructive">
            Could not load settings: {(error as Error).message}. Run the latest database migration first.
          </p>
        ) : null}

        <div className="flex items-center justify-between rounded-lg border p-3">
          <div>
            <p className="text-sm font-semibold">Pause everyone</p>
            <p className="text-xs text-muted-foreground">Agents, subagents and sub-subagents</p>
          </div>
          <Switch checked={allPaused} onCheckedChange={setAll} aria-label="Pause withdrawals for everyone" />
        </div>

        {WITHDRAWAL_ROLES.map(({ role, label }) => (
          <div key={role} className="space-y-3 rounded-lg border p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">{label}</p>
                <p className={`text-xs ${draft[role].paused ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                  {draft[role].paused ? "Withdrawals are paused" : "Withdrawals are allowed"}
                </p>
              </div>
              <Switch checked={draft[role].paused} onCheckedChange={(paused) => update(role, { paused })} aria-label={`Pause withdrawals for ${label}`} />
            </div>
            <div className="space-y-1">
              <Label htmlFor={`wd-msg-${role}`}>Message {label.toLowerCase()} will see</Label>
              <Textarea
                id={`wd-msg-${role}`}
                rows={2}
                maxLength={500}
                value={draft[role].message}
                onChange={(e) => update(role, { message: e.target.value })}
                placeholder={DEFAULT_PAUSE_MESSAGE}
              />
            </div>
          </div>
        ))}

        <Button onClick={() => savePause.mutate()} disabled={busy || isLoading}>
          {savePause.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          Save withdrawal settings
        </Button>

        <div className="space-y-4 border-t pt-5">
          <div className="space-y-1">
            <p className="text-sm font-semibold">Withdrawal limits</p>
            <p className="text-xs text-muted-foreground">
              Per withdrawal, for each person. Example: with a maximum of 10,000 nobody can withdraw more than GHS 10,000 at once.
            </p>
          </div>

          {WITHDRAWAL_ROLES.map(({ role, label }) => {
            const minValue = Number(limits[role].min);
            const showFeeNote = limits[role].min.trim() !== "" && Number.isFinite(minValue) && minValue < 20;
            return (
              <div key={role} className="space-y-3 rounded-lg border p-3">
                <p className="text-sm font-semibold">{label}</p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor={`wd-min-${role}`}>Minimum withdrawal (GHS)</Label>
                    <Input
                      id={`wd-min-${role}`}
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="1"
                      value={limits[role].min}
                      onChange={(e) => updateLimit(role, { min: e.target.value })}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`wd-max-${role}`}>Maximum withdrawal (GHS)</Label>
                    <Input
                      id={`wd-max-${role}`}
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="1"
                      placeholder="No maximum"
                      value={limits[role].max}
                      onChange={(e) => updateLimit(role, { max: e.target.value })}
                    />
                  </div>
                </div>
                {showFeeNote ? (
                  <p className="text-xs text-muted-foreground">
                    Below GHS 20 the 5% fee is less than the GHS 1 Paystack charges you per withdrawal.
                  </p>
                ) : null}
                {limitErrors[role] ? (
                  <p role="alert" className="text-xs font-medium text-destructive">
                    {limitErrors[role]}
                  </p>
                ) : null}
              </div>
            );
          })}

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={copyAgentLimits} disabled={busy || isLoading}>
              Use the same limits for all
            </Button>
            <Button onClick={handleSaveLimits} disabled={busy || isLoading || !saved}>
              {saveLimits.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Save limits
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
