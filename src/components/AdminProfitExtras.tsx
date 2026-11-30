import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatCount, formatMoney, num, profitRpc, profitRpcOrThrow, profitTone, type ProfitPeriod } from "@/lib/adminProfit";

interface Money {
  count: number;
  revenue: number;
  paystack_fees: number;
  cost: number;
  profit: number;
  cost_set?: boolean;
  unit_fee?: number;
}

interface SmsChannel {
  channel: string;
  campaigns: number;
  messages: number;
  pages: number;
  revenue: number;
  cost: number;
  profit: number;
}

interface ExtrasReport {
  agent_registrations: Money;
  afa: Money;
  domains: Money;
  spin: Money;
  products: Money & { by_kind: { kind: string; count: number; revenue: number }[] };
  promo_codes: { count: number; gb: number; claimed: number; revenue: number; by_network: { network: string | null; count: number; gb: number }[] };
  sms: { channels: SmsChannel[]; cost_per_page: number };
  sms_prices: Record<string, number>;
  number_generation?: {
    channels: { channel: string; packs: number; numbers: number; revenue: number; paystack_fees: number; profit: number }[];
    revenue: number;
    paystack_fees: number;
    packs: number;
    numbers: number;
    profit: number;
  };
  api_services: { service: string; orders: number; sales: number; profit: number }[];
  total_profit: number;
  paystack_fee_percent: number;
}

interface ExtraCost {
  key: string;
  label: string;
  cost: number | null;
}

const CHANNEL_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  packages: "Packages page",
  storefront: "Storefront",
  api: "SMS API",
};

const KIND_LABELS: Record<string, string> = {
  product_post: "Product posts",
  product_plan: "Dashboard / storefront plans (week or month)",
  product_boost: "Product boosts",
  guest_product: "Guest product payments",
};

function Row({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-medium ${tone ?? ""}`}>{value}</span>
    </div>
  );
}

function MoneyCard({ title, data, note, children }: { title: string; data: Money; note?: string; children?: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base">{title}</CardTitle>
          <span className="text-xs text-muted-foreground">{formatCount(data.count)} paid</span>
        </div>
        <p className={`text-2xl font-bold ${profitTone(data.profit)}`}>{formatMoney(data.profit)}</p>
        <p className="text-xs text-muted-foreground">Profit</p>
      </CardHeader>
      <CardContent className="space-y-1.5 text-sm">
        <Row label="Amount paid (price you set)" value={formatMoney(data.revenue)} />
        <Row label="Paystack fees (absorbed)" value={formatMoney(data.paystack_fees)} />
        <Row label="Provider cost" value={formatMoney(data.cost)} />
        {data.cost_set === false && data.count > 0 && (
          <p className="flex items-start gap-1.5 pt-1 text-xs text-yellow-700 dark:text-yellow-300">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            No provider cost set in the Cost prices tab, so profit is the full amount.
          </p>
        )}
        {children}
        {note && <p className="pt-1 text-xs text-muted-foreground">{note}</p>}
      </CardContent>
    </Card>
  );
}

export default function AdminProfitExtras({ period, from, to }: { period: ProfitPeriod; from: string | null; to: string | null }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-profit-extras", period, from, to],
    queryFn: () =>
      profitRpcOrThrow<ExtrasReport>("admin_profit_extras", {
        p_period: period,
        p_from: period === "custom" ? from : null,
        p_to: period === "custom" ? to : null,
      }),
  });

  if (isLoading) {
    return (
      <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading registrations, products, domains and SMS profit...
      </div>
    );
  }
  if (error || !data) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Could not load the extra profit sections{error instanceof Error ? `: ${error.message}` : "."}
      </p>
    );
  }

  const numberGen = data.number_generation ?? { channels: [], revenue: 0, paystack_fees: 0, packs: 0, numbers: 0, profit: 0 };
  const prices = data.sms_prices ?? {};
  const providerPage = num(data.sms.cost_per_page);
  const smsTotal = data.sms.channels.reduce((sum, row) => sum + num(row.profit), 0);
  const smsRows = [
    { channel: "dashboard", recipient: prices.dashboard_recipient, page: prices.dashboard_page },
    { channel: "packages", recipient: prices.packages_recipient, page: prices.packages_page },
    { channel: "storefront", recipient: prices.storefront_recipient, page: prices.storefront_page },
    { channel: "api", recipient: prices.api_recipient, page: prices.api_page },
  ];
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Additional profit included in Total profit above</CardTitle>
          <p className={`text-2xl font-bold ${profitTone(data.total_profit)}`}>
            {formatMoney(data.total_profit)}
          </p>
          <p className="text-xs text-muted-foreground">
            Agent registrations, AFA, completed domain purchases, spin payments and product payments. Bulk SMS is already included in the main profit total; sub-agent registration payments are passed to the registering agent and excluded.
            Paystack fee used: {num(data.paystack_fee_percent)}% of the price you set (the Paystack charge added on top is not your price).
          </p>
        </CardHeader>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <MoneyCard
          title="Agent registrations"
          data={data.agent_registrations}
          note={`Registration fee: ${formatMoney(data.agent_registrations.unit_fee)}. The amount paid is almost entirely profit.`}
        />
        <MoneyCard title="AFA registrations" data={data.afa} note="Set the provider cost per AFA registration in Cost prices." />
        <MoneyCard title="Completed domain purchases" data={data.domains} note="Pending purchases are excluded. Set your registrar cost per completed domain in Cost prices." />
        <MoneyCard title="Spin to win payments" data={data.spin} note="Money paid to spin. Free data won is counted under Free data given away." />
        <MoneyCard title="Product payments" data={data.products} note="Posts, boosts and every weekly or monthly dashboard or storefront plan.">
          {data.products.by_kind.length > 0 && (
            <div className="mt-2 space-y-1 border-t border-border pt-2 text-xs">
              {data.products.by_kind.map((row) => (
                <div key={row.kind} className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground">
                    {KIND_LABELS[row.kind] ?? row.kind} ({formatCount(row.count)})
                  </span>
                  <span className="font-medium">{formatMoney(row.revenue)}</span>
                </div>
              ))}
            </div>
          )}
        </MoneyCard>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Ad number packs</CardTitle>
          <p className={`text-2xl font-bold ${profitTone(numberGen.profit)}`}>{formatMoney(numberGen.profit)}</p>
          <p className="text-xs text-muted-foreground">
            Revenue from generated-number packs (GH₵ 1.50 / 3.00 / 6.00 for 250 / 500 / 1,000 numbers). Numbers cost nothing to make, so profit is revenue minus the Paystack fee on public Paystack sales. Wallet purchases in dashboards carry no Paystack fee. Already included in Total profit above.
          </p>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label={`Revenue (${formatCount(numberGen.packs)} packs, ${formatCount(numberGen.numbers)} numbers)`} value={formatMoney(numberGen.revenue)} />
          <Row label="Paystack fees" value={formatMoney(numberGen.paystack_fees)} />
          {numberGen.channels.length === 0 ? (
            <p className="text-xs text-muted-foreground">No number packs sold in this period.</p>
          ) : (
            <div className="space-y-2 border-t border-border pt-2">
              {numberGen.channels.map((row) => (
                <div key={row.channel} className="space-y-1">
                  <Row label={`${CHANNEL_LABELS[row.channel] ?? row.channel} (${formatCount(row.packs)} packs, ${formatCount(row.numbers)} numbers)`} value={formatMoney(row.profit)} tone={profitTone(row.profit)} />
                  <p className="text-xs text-muted-foreground">Paid {formatMoney(row.revenue)} - Paystack fee {formatMoney(row.paystack_fees)}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Bulk SMS by channel</CardTitle>
            <p className={`text-2xl font-bold ${profitTone(smsTotal)}`}>{formatMoney(smsTotal)}</p>
            <p className="text-xs text-muted-foreground">Profit after TxtConnect&apos;s provider cost of {formatMoney(providerPage)} per SMS page. Set that provider rate in Cost prices → General settings.</p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="py-1 pr-2 font-medium">Channel</th>
                    <th className="py-1 pr-2 font-medium">You charge / recipient</th>
                    <th className="py-1 pr-2 font-medium">You charge / page</th>
                    <th className="py-1 font-medium">TxtConnect cost / page</th>
                  </tr>
                </thead>
                <tbody>
                  {smsRows.map((row) => (
                    <tr key={row.channel} className="border-t border-border">
                      <td className="py-1 pr-2">{CHANNEL_LABELS[row.channel]}</td>
                      <td className="py-1 pr-2">{formatMoney(row.recipient)}</td>
                      <td className="py-1 pr-2">{formatMoney(row.page)}</td>
                      <td className="py-1">{formatMoney(providerPage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.sms.channels.length === 0 ? (
              <p className="text-xs text-muted-foreground">No SMS campaigns sent in this period.</p>
            ) : (
              <div className="space-y-2 border-t border-border pt-2">
                {data.sms.channels.map((row) => (
                  <div key={row.channel} className="space-y-1">
                    <Row label={`${CHANNEL_LABELS[row.channel] ?? row.channel} (${formatCount(row.messages)} SMS, ${formatCount(row.pages)} pages)`} value={formatMoney(row.profit)} tone={profitTone(row.profit)} />
                    <p className="text-xs text-muted-foreground">
                      Paid {formatMoney(row.revenue)} - provider {formatMoney(row.cost)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">API services</CardTitle>
              <p className="text-xs text-muted-foreground">Everything API users bought through the API in this period.</p>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              {data.api_services.length === 0 ? (
                <p className="text-xs text-muted-foreground">No API purchases in this period.</p>
              ) : (
                data.api_services.map((row) => (
                  <div key={row.service} className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      {row.service} ({formatCount(row.orders)})
                    </span>
                    <span className="font-medium">
                      {formatMoney(row.sales)}
                      <span className={`ml-2 text-xs ${profitTone(row.profit)}`}>profit {formatMoney(row.profit)}</span>
                    </span>
                  </div>
                ))
              )}
              <p className="pt-1 text-xs text-muted-foreground">Data bundle API profit is already in the Data total above.</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-base">Promo codes created</CardTitle>
                <span className="text-xs text-muted-foreground">{formatCount(data.promo_codes.count)} codes</span>
              </div>
              <p className="text-2xl font-bold">{formatCount(data.promo_codes.gb)} GB</p>
              <p className="text-xs text-muted-foreground">Issued codes are shown for reference only; no cash revenue is recorded for creating a code.</p>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <Row label="Claimed" value={formatCount(data.promo_codes.claimed)} />
              {data.promo_codes.by_network.map((row) => (
                <div key={row.network ?? "unknown"} className="flex items-center justify-between gap-2 text-xs">
                  <span className="uppercase text-muted-foreground">{row.network ?? "unknown"} ({formatCount(row.count)})</span>
                  <span className="font-medium">{formatCount(row.gb)} GB</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

export function AdminProfitExtraCosts() {
  const queryClient = useQueryClient();
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin-profit-extra-costs"],
    queryFn: () => profitRpcOrThrow<ExtraCost[]>("admin_profit_extra_costs"),
  });

  const save = async (item: ExtraCost) => {
    const text = (drafts[item.key] ?? "").trim();
    const value = text === "" ? null : Number(text);
    if (value !== null && (!Number.isFinite(value) || value < 0)) {
      setMessage("Enter a valid amount of zero or more.");
      return;
    }
    setSaving(item.key);
    setMessage(null);
    const { error: rpcError } = await profitRpc("admin_set_extra_cost", { p_key: item.key, p_cost: value });
    setSaving(null);
    if (rpcError) {
      setMessage(rpcError.message);
      return;
    }
    setDrafts((current) => {
      const next = { ...current };
      delete next[item.key];
      return next;
    });
    setMessage(`${item.label} saved.`);
    await queryClient.invalidateQueries({ queryKey: ["admin-profit-extra-costs"] });
    await queryClient.invalidateQueries({ queryKey: ["admin-profit-extras"] });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Provider costs: agent registration, AFA and domains</CardTitle>
        <p className="text-xs text-muted-foreground">
          Enter your provider&apos;s cost per paid agent registration, AFA registration, or completed domain. Leave a cost blank only when there is no provider charge.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
        {error && <p className="text-sm text-destructive">{error instanceof Error ? error.message : "Could not load costs."}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {(data ?? []).map((item) => (
            <div key={item.key} className="space-y-1">
              <Label htmlFor={`extra-cost-${item.key}`}>{item.label}</Label>
              <div className="flex gap-2">
                <Input
                  id={`extra-cost-${item.key}`}
                  inputMode="decimal"
                  placeholder="0.00"
                  value={drafts[item.key] ?? (item.cost === null ? "" : String(item.cost))}
                  onChange={(event) => setDrafts((current) => ({ ...current, [item.key]: event.target.value }))}
                />
                <Button type="button" onClick={() => void save(item)} disabled={saving === item.key}>
                  {saving === item.key ? "Saving..." : "Save"}
                </Button>
              </div>
            </div>
          ))}
        </div>
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      </CardContent>
    </Card>
  );
}
