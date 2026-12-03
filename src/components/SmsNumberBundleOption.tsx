import { Sparkles } from "lucide-react";
import { Label } from "@/components/ui/label";
import { NUMBER_PACK_NETWORKS, PUBLIC_NUMBER_PACKS, type NumberPackNetwork } from "@/lib/numberPacks";

type Props = {
  count: number;
  network: NumberPackNetwork;
  onCountChange: (count: number) => void;
  onNetworkChange: (network: NumberPackNetwork) => void;
};

export default function SmsNumberBundleOption({ count, network, onCountChange, onNetworkChange }: Props) {
  return (
    <div className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-3">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
        Add fresh numbers to this SMS (optional)
      </p>
      <p className="text-xs text-muted-foreground text-pretty">
        Add a pack of brand-new 10-digit Ghana MTN and Telecel numbers. The pack fee is included in your SMS total below, so you pay once with Paystack. The numbers are generated after payment and your message is sent to them along with your own recipients.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="bundle-pack-count">Pack</Label>
          <select
            id="bundle-pack-count"
            value={count}
            onChange={(event) => onCountChange(Number(event.target.value))}
            className="w-full rounded-md border bg-background px-2 py-2 text-sm"
          >
            <option value={0}>No extra numbers</option>
            {PUBLIC_NUMBER_PACKS.map((item) => (
              <option key={item.count} value={item.count}>{item.count} numbers - GH₵ {item.price.toFixed(2)}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="bundle-pack-network">Network</Label>
          <select
            id="bundle-pack-network"
            value={network}
            onChange={(event) => onNetworkChange(event.target.value as NumberPackNetwork)}
            disabled={count === 0}
            className="w-full rounded-md border bg-background px-2 py-2 text-sm disabled:opacity-50"
          >
            {NUMBER_PACK_NETWORKS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
