import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatMoney, num, profitRpcOrThrow, type ProfitReport } from "@/lib/adminProfit";

type Series = "total" | "data";
type ChartType = "bar" | "line";

const MAX_TOTAL_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;

const axisTick = { fontSize: 11, fill: "hsl(var(--foreground))" };
const tooltipStyles = {
  contentStyle: {
    background: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    color: "hsl(var(--foreground))",
  },
  labelStyle: { color: "hsl(var(--foreground))", fontWeight: 600 },
  itemStyle: { color: "hsl(var(--foreground))" },
};

function localDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dayLabel(key: string): string {
  return new Date(`${key}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

function listDays(from?: string, to?: string): string[] {
  if (!from || !to) return [];
  const end = new Date(to);
  const start = new Date(Math.max(new Date(from).getTime(), end.getTime() - (MAX_TOTAL_DAYS - 1) * DAY_MS));
  const days: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  while (cursor <= last && days.length < MAX_TOTAL_DAYS) {
    days.push(localDayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return days;
}

export default function AdminProfitChart({ report }: { report: ProfitReport }) {
  const [series, setSeries] = useState<Series>("total");
  const [chartType, setChartType] = useState<ChartType>("bar");

  const days = useMemo(() => listDays(report.from, report.to), [report.from, report.to]);

  const totalQuery = useQuery({
    queryKey: ["admin-profit-total-daily", report.from, report.to],
    enabled: series === "total" && days.length > 0,
    staleTime: 60_000,
    queryFn: async () => {
      const rows = await Promise.all(
        days.map(async (day) => {
          const params = {
            p_period: "custom",
            p_from: new Date(`${day}T00:00:00`).toISOString(),
            p_to: new Date(`${day}T23:59:59.999`).toISOString(),
          };
          const [daily, extras] = await Promise.all([
            profitRpcOrThrow<ProfitReport>("admin_profit_report", params),
            profitRpcOrThrow<{ total_profit: number }>("admin_profit_extras", params),
          ]);
          return { day: dayLabel(day), profit: num(daily.total_profit) + num(extras.total_profit) };
        }),
      );
      return rows;
    },
  });

  const dataSeries = useMemo(
    () =>
      (report.data_daily ?? []).map((row) => ({
        day: new Date(row.day).toLocaleDateString(undefined, { day: "numeric", month: "short" }),
        profit: num(row.revenue) - num(row.cost),
      })),
    [report.data_daily],
  );

  const chartData = series === "total" ? totalQuery.data ?? [] : dataSeries;
  const title = series === "total" ? "Total profit per day" : "Data profit per day";
  const loading = series === "total" && totalQuery.isLoading;

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
        <CardTitle className="text-base">{title}</CardTitle>
        <div className="flex flex-wrap gap-2">
          <div className="flex gap-1" role="group" aria-label="Profit shown">
            <Button size="sm" variant={series === "total" ? "default" : "outline"} onClick={() => setSeries("total")}>
              Total
            </Button>
            <Button size="sm" variant={series === "data" ? "default" : "outline"} onClick={() => setSeries("data")}>
              Data only
            </Button>
          </div>
          <div className="flex gap-1" role="group" aria-label="Chart type">
            <Button size="sm" variant={chartType === "bar" ? "default" : "outline"} onClick={() => setChartType("bar")}>
              Bar
            </Button>
            <Button size="sm" variant={chartType === "line" ? "default" : "outline"} onClick={() => setChartType("line")}>
              Line
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {series === "total" && days.length === MAX_TOTAL_DAYS && (
          <p className="pb-2 text-xs text-muted-foreground">Showing the last {MAX_TOTAL_DAYS} days of this period.</p>
        )}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Calculating daily profit...
          </div>
        ) : totalQuery.error && series === "total" ? (
          <p role="alert" className="py-8 text-center text-sm text-destructive">
            Could not load daily total profit: {(totalQuery.error as Error).message}
          </p>
        ) : chartData.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No sales in this period.</p>
        ) : (
          <div className="h-64 w-full" role="img" aria-label={`${chartType} chart of ${title.toLowerCase()}`}>
            <ResponsiveContainer width="100%" height="100%">
              {chartType === "bar" ? (
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="day" tick={axisTick} stroke="hsl(var(--muted-foreground))" />
                  <YAxis tick={axisTick} stroke="hsl(var(--muted-foreground))" width={52} />
                  <Tooltip
                    {...tooltipStyles}
                    cursor={{ fill: "hsl(var(--muted))", opacity: 0.4 }}
                    formatter={(value: number) => [formatMoney(value), "Profit"]}
                  />
                  <Bar dataKey="profit" radius={[4, 4, 0, 0]}>
                    {chartData.map((entry) => (
                      <Cell key={entry.day} fill={entry.profit >= 0 ? "hsl(var(--primary))" : "hsl(var(--destructive))"} />
                    ))}
                  </Bar>
                </BarChart>
              ) : (
                <LineChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis dataKey="day" tick={axisTick} stroke="hsl(var(--muted-foreground))" />
                  <YAxis tick={axisTick} stroke="hsl(var(--muted-foreground))" width={52} />
                  <Tooltip {...tooltipStyles} formatter={(value: number) => [formatMoney(value), "Profit"]} />
                  <Line
                    type="monotone"
                    dataKey="profit"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={{ r: 3, fill: "hsl(var(--primary))" }}
                    activeDot={{ r: 5 }}
                  />
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
