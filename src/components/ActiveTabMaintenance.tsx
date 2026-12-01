import { useQuery } from "@tanstack/react-query";
import TabMaintenanceOverlay from "@/components/TabMaintenanceOverlay";
import { fetchTabControls, isTabUnavailable, type TabControls } from "@/lib/tabControls";
import { invalidateCache } from "@/lib/cachedQuery";

type Props = { active: string; label?: string; onReturn?: () => void };

const EMPTY_CONTROLS: TabControls = {};

export default function ActiveTabMaintenance({ active, label, onReturn }: Props) {
  // Every instance shares this one query, so the page makes a single request per interval.
  // Polling pauses while the tab is hidden. The cached entry is dropped so each poll sees fresh data.
  const { data: controls = EMPTY_CONTROLS } = useQuery({
    queryKey: ["tab-controls"],
    queryFn: () => {
      invalidateCache("app_settings:tab_controls");
      return fetchTabControls();
    },
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
  // The subscription catalog intentionally renders inactive services as unavailable cards.
  // Do not replace the catalog with the generic maintenance screen.
  if (active === "subscription") return null;

  const aliases: Record<string, string[]> = {
    instant: ["instant", "data-airtime", "data_and_airtime", "airtime"],
    data: ["data", "cheap-data", "cheap_data"],
    packages: ["packages", "package"],
    services: ["services", "service"],
    products: ["products", "product"],
    "social-boost": ["social-boost", "social_boost", "socialBoost"],
  };
  const control = [active, ...(aliases[active] ?? [])].map((key) => controls[key]).find(Boolean);
  if (!control || !isTabUnavailable(control)) return null;
  return <TabMaintenanceOverlay label={label ?? active} {...control} onReturn={() => {
    if (onReturn) {
      onReturn();
      return;
    }
    if (window.history.length > 1) window.history.go(-1);
  }} />;
}
