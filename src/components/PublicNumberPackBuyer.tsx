import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import GeneratedNumbersViewer from "@/components/GeneratedNumbersViewer";

type Network = "mixed" | "mtn" | "telecel";
type PaidPack = { reference: string; count: number; network: string; created_at: string; numbers: string[] };
type Props = { salesChannel: "storefront" | "packages"; onUse: (numbers: string[]) => void };

const PACKS = [
  { count: 250, price: 1.5 },
  { count: 500, price: 3 },
  { count: 1000, price: 6 },
] as const;

const NETWORK_LABELS: Record<string, string> = { mixed: "MTN + Telecel", mtn: "MTN", telecel: "Telecel" };
// Guests have no account, so the references of the packs they paid for are kept on this device.
const REFS_KEY = "dp_number_pack_refs";

const readRefs = (): string[] => {
  try {
    const parsed = JSON.parse(localStorage.getItem(REFS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string").slice(0, 20) : [];
  } catch {
    return [];
  }
};

const saveRef = (reference: string) => {
  const next = [reference, ...readRefs().filter((item) => item !== reference)].slice(0, 20);
  localStorage.setItem(REFS_KEY, JSON.stringify(next));
  return next;
};

export default function PublicNumberPackBuyer({ salesChannel, onUse }: Props) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [count, setCount] = useState<number>(250);
  const [network, setNetwork] = useState<Network>("mixed");
  const [phone, setPhone] = useState("");
  const [paying, setPaying] = useState(false);
  const [refs, setRefs] = useState<string[]>(readRefs);

  const pack = PACKS.find((item) => item.count === count) ?? PACKS[0];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("number_pack") !== "success") return;
    const reference = params.get("reference") || params.get("trxref");
    if (reference) setRefs(saveRef(reference));
    params.delete("number_pack");
    params.delete("reference");
    params.delete("trxref");
    const query = params.toString();
    window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, []);

  const { data: packs = [], isFetching } = useQuery({
    queryKey: ["paid-number-packs", refs],
    enabled: refs.length > 0,
    queryFn: async () => {
      const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: Error | null }>;
      const { data, error } = await rpc.call(supabase, "get_paid_sms_numbers", { p_references: refs });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as PaidPack[];
    },
    refetchInterval: (query) => {
      const found = new Set((query.state.data ?? []).map((item) => item.reference));
      return refs.some((ref) => !found.has(ref)) ? 4000 : false;
    },
  });

  const confirming = refs.filter((ref) => !packs.some((item) => item.reference === ref));

  const buy = async () => {
    const digits = phone.replace(/\D/g, "");
    if (!/^\d{9,15}$/.test(digits)) {
      toast({ title: "Enter your phone number", description: "We need it for your payment receipt.", variant: "destructive" });
      return;
    }
    setPaying(true);
    const { data, error } = await supabase.functions.invoke("initialize-payment", {
      body: {
        phone: digits,
        amount: pack.price,
        callback_url: `${window.location.origin}${window.location.pathname}?number_pack=success`,
        metadata: { type: "sms_number_pack", generate_count: pack.count, generate_network: network, sales_channel: salesChannel },
      },
    });
    let details = data?.error || error?.message || "Could not start the payment.";
    if (error?.context) {
      try {
        const body = await error.context.clone().json();
        details = body?.error || details;
      } catch {
        /* keep the generic message */
      }
    }
    if (error || data?.error || !data?.authorization_url) {
      setPaying(false);
      toast({ title: "Payment unavailable", description: details, variant: "destructive" });
      return;
    }
    setRefs(saveRef(data.reference));
    void queryClient.invalidateQueries({ queryKey: ["paid-number-packs"] });
    window.location.href = data.authorization_url;
  };

  return (
    <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
        Generate fresh numbers for your ad
      </p>
      <p className="text-xs text-muted-foreground text-pretty">
        Buy a pack of brand-new 10-digit Ghana MTN and Telecel numbers. Pay once with Paystack and the numbers appear here straight away. You can use them in your SMS, but they cannot be copied.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="pack-count">Pack</Label>
          <select id="pack-count" value={count} onChange={(event) => setCount(Number(event.target.value))} className="w-full rounded-md border bg-background px-2 py-2 text-sm">
            {PACKS.map((item) => (
              <option key={item.count} value={item.count}>{item.count} numbers - GH₵ {item.price.toFixed(2)}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="pack-network">Network</Label>
          <select id="pack-network" value={network} onChange={(event) => setNetwork(event.target.value as Network)} className="w-full rounded-md border bg-background px-2 py-2 text-sm">
            <option value="mixed">MTN + Telecel</option>
            <option value="mtn">MTN only</option>
            <option value="telecel">Telecel only</option>
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="pack-phone">Your phone number</Label>
          <Input id="pack-phone" inputMode="tel" placeholder="024XXXXXXX" value={phone} onChange={(event) => setPhone(event.target.value)} />
        </div>
      </div>
      <Button type="button" onClick={() => void buy()} disabled={paying} className="w-full sm:w-auto">
        {paying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}
        {paying ? "Opening Paystack..." : `Pay GH₵ ${pack.price.toFixed(2)} and generate ${pack.count}`}
      </Button>
      <p className="text-xs text-muted-foreground">A small Paystack fee is added at checkout.</p>

      {confirming.length > 0 && (
        <p className="flex items-center gap-2 rounded-md border border-primary/30 bg-background/60 p-2 text-xs" role="status">
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
          Confirming your payment and generating numbers. This usually takes a few seconds.
        </p>
      )}

      {packs.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm font-semibold">My generated numbers</p>
          {packs.map((item) => (
            <GeneratedNumbersViewer
              key={item.reference}
              numbers={item.numbers}
              label={`${item.count} ${NETWORK_LABELS[item.network] ?? "MTN + Telecel"} numbers - ${new Date(item.created_at).toLocaleString()}`}
              onUse={onUse}
            />
          ))}
        </div>
      )}
      {isFetching && packs.length === 0 && confirming.length === 0 && refs.length > 0 && (
        <p className="text-xs text-muted-foreground">Loading your numbers...</p>
      )}
    </div>
  );
}
