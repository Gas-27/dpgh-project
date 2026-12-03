import { Card, CardContent } from "@/components/ui/card";
import { Info } from "lucide-react";

export function StoreRefundInfoBox() {
  return (
    <Card className="border-blue-500/30 bg-blue-500/5">
      <CardContent className="p-4 flex items-start gap-3">
        <Info className="h-5 w-5 text-blue-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-blue-400">How refunds work</p>
          <p className="text-xs text-blue-300/80">
            When an order that was paid with Paystack is refunded, the money is sent straight back to the customer&apos;s mobile money or card. Any profit you made on that order is taken back from your wallet at the same time.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
