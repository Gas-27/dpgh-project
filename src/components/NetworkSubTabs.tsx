import { Button } from "@/components/ui/button";
import { useMtnBmiEnabled } from "@/lib/mtnBmi";
import { getActiveSpecialNetworks, getNetworkFamily } from "@/lib/networkConfig";
import {
  bundlesKeyFor,
  getSpecialOfferLabel,
  hasSellableInstant,
  resolveSelectedNetwork,
  shouldOfferBundlesTab,
  shouldOfferSpecialTab,
  type MtnBaseNetwork,
} from "@/lib/mtnInstant";

type PackageLike = { network?: string | null; active?: boolean | null };

type Props = {
  /** Current network key, e.g. "mtn", "mtn_special", "mashup", "telecel", "telecel_special". */
  value: string;
  onChange: (value: string) => void;
  packages: PackageLike[];
  className?: string;
};

type SubTabOption = {
  key: string;
  label: string;
  /** Network key that must have active packages for this option to show. Omit for the always-on bundles option. */
  requires?: string;
  active: { backgroundColor: string; borderColor: string; color: string };
};

const YELLOW = { backgroundColor: "#fbbf24", borderColor: "#fbbf24", color: "#000" };
const RED = { backgroundColor: "#ef4444", borderColor: "#ef4444", color: "#fff" };
const ORANGE = { backgroundColor: "#f97316", borderColor: "#f97316", color: "#fff" };

const SUB_TABS: Record<string, SubTabOption[]> = {
  mtn: [
    { key: "mtn_bundles", label: "MTN Bundles", active: YELLOW },
    { key: "mtn_special", label: "MTN Special", requires: "mtn_special", active: YELLOW },
    { key: "mtn_bmi", label: "MTN BMI", requires: "mtn_bmi", active: YELLOW },
  ],
  mtn_express: [
    { key: "mtn_express_bundles", label: "MTN Express Bundles", active: YELLOW },
    { key: "mtn_express_special", label: "MTN Special", requires: "mtn_special", active: YELLOW },
  ],
  telecel: [
    { key: "telecel", label: "Telecel Bundles", active: RED },
    { key: "telecel_special", label: "Telecel Special", requires: "telecel_special", active: RED },
  ],
};

/**
 * "Bundles / Special / MashUp" sub-tabs shown under the MTN and Telecel tabs.
 * Renders nothing unless at least one special network has an active package.
 */
export default function NetworkSubTabs({ value, onChange, packages, className = "" }: Props) {
  const bmiEnabled = useMtnBmiEnabled();
  const family = getNetworkFamily(value);
  const config = SUB_TABS[family];
  if (!config) return null;

  const activeSpecials: string[] = getActiveSpecialNetworks(packages).filter((key) => key !== "mtn_bmi" || bmiEnabled);
  const isMtnBase = family === "mtn" || family === "mtn_express";
  const instantLive = isMtnBase && hasSellableInstant(packages);
  const filtered = config
    .filter((option) => {
      if (isMtnBase) {
        if (option.key === bundlesKeyFor(family as MtnBaseNetwork)) return shouldOfferBundlesTab(packages, family as MtnBaseNetwork);
        if (option.requires === "mtn_special") return shouldOfferSpecialTab(packages, family as MtnBaseNetwork);
      }
      return !option.requires || activeSpecials.includes(option.requires);
    })
    .map((option) => (isMtnBase && option.requires === "mtn_special" ? { ...option, label: getSpecialOfferLabel(packages) } : option));
  // While MTN Instant is on sale it comes first; otherwise the order is as it always was.
  const options = instantLive ? [...filtered].sort((a, b) => Number(b.requires === "mtn_special") - Number(a.requires === "mtn_special")) : filtered;
  if (options.length < 2 && !instantLive) return null;

  const currentKey = resolveSelectedNetwork(value === "mtn_mashup" ? "mashup" : value, packages);
  const isSelected = (option: SubTabOption) => (isMtnBase && option.key === bundlesKeyFor(family as MtnBaseNetwork) ? currentKey === family : currentKey === option.key);

  return (
    <div className={`flex w-full items-center justify-center gap-2 ${className}`} role="tablist" aria-label={options.map((o) => o.label).join(", ")}>
      {options.map((option) => {
        const selected = isSelected(option);
        return (
          <Button
            key={option.key}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.key)}
            className={`network-subtab h-8 min-w-0 flex-1 whitespace-nowrap rounded-full border px-2 text-[11px] font-bold shadow-none transition-colors min-[400px]:px-3 min-[400px]:text-xs sm:flex-none sm:px-5 sm:text-sm ${selected ? "network-subtab-active" : "network-tab-inactive"}`}
            style={selected ? option.active : undefined}
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}
