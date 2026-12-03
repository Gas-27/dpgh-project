import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatCount, formatMoney, num, profitTone, type OwnedStoresProfit } from "@/lib/adminProfit";

const KIND_LABELS: Record<string, string> = {
  sale_profit: "Data sales profit",
  sale_commission: "Sales commission",
  commission: "Upline commission",
  afa_profit: "AFA profit",
  afa_commission: "AFA commission",
  purchase_commission: "Airtime & bills commission",
  refund_profit_reversal: "Profit taken back on refunds",
};

function kindLabel(kind: string): string {
  if (KIND_LABELS[kind]) return KIND_LABELS[kind];
  const text = kind.replace(/_/g, " ").trim();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function storeKindLabel(kind: string): string {
  return kind.toLowerCase().includes("sub") ? "Subagent" : "Agent";
}

export default function AdminOwnedStoresCard({ ownedStores }: { ownedStores: OwnedStoresProfit }) {
  const [open, setOpen] = useState(false);
  const stores = ownedStores.stores ?? [];
  const kinds = Object.entries(ownedStores.by_kind ?? {}).filter(([, amount]) => num(amount) !== 0);

  return (
    <Card>
      <CardHeader className="pb-2">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-controls="owned-stores-details"
          className="flex w-full items-start justify-between gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <div className="space-y-1">
            <CardTitle className="text-base">Your stores</CardTitle>
            <p className={`text-2xl font-bold ${profitTone(ownedStores.profit)}`}>{formatMoney(ownedStores.profit)}</p>
            <p className="text-xs text-muted-foreground">Profit made by stores you own</p>
          </div>
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            {formatCount(stores.length)} {stores.length === 1 ? "store" : "stores"}
            <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </span>
        </button>
      </CardHeader>
      {open && (
        <CardContent id="owned-stores-details" className="space-y-3 text-sm">
          {stores.length === 0 ? (
            <p className="text-xs text-muted-foreground">No store profit in this period.</p>
          ) : (
            <div className="space-y-1.5">
              {stores.map((store) => (
                <div key={store.store_id} className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{store.store_name || "Unnamed store"}</span>
                    <Badge variant="secondary" className="shrink-0">
                      {storeKindLabel(store.store_kind)}
                    </Badge>
                  </span>
                  <span className={`shrink-0 font-medium ${profitTone(store.profit)}`}>{formatMoney(store.profit)}</span>
                </div>
              ))}
            </div>
          )}
          {kinds.length > 0 && (
            <div className="space-y-1 border-t border-border pt-2">
              {kinds.map(([kind, amount]) => (
                <div key={kind} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">{kindLabel(kind)}</span>
                  <span className={`font-medium ${profitTone(amount)}`}>{formatMoney(amount)}</span>
                </div>
              ))}
            </div>
          )}
          {ownedStores.note && <p className="text-xs text-muted-foreground">{ownedStores.note}</p>}
        </CardContent>
      )}
    </Card>
  );
}
