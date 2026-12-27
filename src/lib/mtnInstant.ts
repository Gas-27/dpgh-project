export const MTN_INSTANT_KEY = "mtn_instant" as const;
export const MTN_SPECIAL_KEY = "mtn_special" as const;
export const MTN_INSTANT_LABEL = "MTN Instant";
export const MTN_INSTANT_CHECK_FUNCTION = "mtn-instant-check";
export const MTN_INSTANT_BULK_LIMIT = 100;

export const NOT_ELIGIBLE_TITLE = "Number not verified yet";
export const CHECKING_NUMBER_TEXT = "Checking number...";
export const CHECK_UNAVAILABLE_MESSAGE =
  "We could not check this number right now. You have not been charged. Please try again in a minute.";

type PackageLike = {
  network?: string | null;
  active?: boolean | null;
  price?: number | string | null;
};

const normalizeKey = (value?: string | null) => String(value ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");

export const isMtnInstantNetwork = (value?: string | null): boolean => normalizeKey(value) === MTN_INSTANT_KEY;

/** An MTN Instant package that may be sold: switched on and priced above 0. */
export const isSellableInstantPackage = (pkg?: PackageLike | null): boolean =>
  !!pkg && isMtnInstantNetwork(pkg.network) && pkg.active === true && Number(pkg.price) > 0;

export const hasSellableInstant = (packages: PackageLike[] | null | undefined): boolean =>
  (packages ?? []).some(isSellableInstantPackage);

/**
 * Safe switch-over: MTN Special stays on sale until at least one MTN Instant package is
 * switched on. From then on MTN Instant takes its place everywhere.
 */
export const getSpecialOfferKey = (packages: PackageLike[] | null | undefined): typeof MTN_INSTANT_KEY | typeof MTN_SPECIAL_KEY =>
  hasSellableInstant(packages) ? MTN_INSTANT_KEY : MTN_SPECIAL_KEY;

export const getSpecialOfferLabel = (packages: PackageLike[] | null | undefined): string =>
  getSpecialOfferKey(packages) === MTN_INSTANT_KEY ? MTN_INSTANT_LABEL : "MTN Special";

/**
 * Packages for customer-facing lists. While no MTN Instant package is sellable every
 * mtn_instant row is hidden; once one is sellable MTN Special is no longer offered and
 * only sellable MTN Instant packages remain.
 */
export const applySpecialSwitchOver = <T extends PackageLike>(packages: T[] | null | undefined): T[] => {
  const list = packages ?? [];
  const instantLive = hasSellableInstant(list);
  return list.filter((pkg) => {
    const key = normalizeKey(pkg.network);
    if (key === MTN_INSTANT_KEY) return instantLive && isSellableInstantPackage(pkg);
    if (key === MTN_SPECIAL_KEY) return !instantLive;
    return true;
  });
};

export type MtnBaseNetwork = "mtn" | "mtn_express";

/** True when at least one normal package of this MTN network is switched on. */
export const hasActiveBundles = (packages: PackageLike[] | null | undefined, base: MtnBaseNetwork): boolean =>
  (packages ?? []).some((pkg) => normalizeKey(pkg.network) === base && pkg.active !== false);

/** True when every normal package of this MTN network is switched off. */
export const areCheapBundlesOff = (packages: PackageLike[] | null | undefined, base: MtnBaseNetwork): boolean =>
  !hasActiveBundles(packages, base);

/** The tab shows only MTN Instant: cheap bundles are all off and MTN Instant has sellable packages. */
export const shouldShowOnlyInstant = (packages: PackageLike[] | null | undefined, base: MtnBaseNetwork): boolean =>
  hasSellableInstant(packages) && areCheapBundlesOff(packages, base);

/**
 * Explicit keys for the "Bundles" sub-tab. The base keys (mtn, mtn_express) mean "default":
 * MTN Instant while it is on sale, the normal bundles otherwise. These keys are page state
 * only and must never reach the database, an order or initialize-payment.
 */
export const MTN_BUNDLES_KEY = "mtn_bundles" as const;
export const MTN_EXPRESS_BUNDLES_KEY = "mtn_express_bundles" as const;

export const bundlesKeyFor = (base: MtnBaseNetwork): string => (base === "mtn" ? MTN_BUNDLES_KEY : MTN_EXPRESS_BUNDLES_KEY);
export const specialKeyFor = (base: MtnBaseNetwork): string => (base === "mtn" ? "mtn_special" : "mtn_express_special");

export const isBundlesKey = (value?: string | null): boolean => {
  const key = normalizeKey(value);
  return key === MTN_BUNDLES_KEY || key === MTN_EXPRESS_BUNDLES_KEY;
};

/** Page state to a real network key: the bundles keys become mtn / mtn_express, everything else is unchanged. */
export const toBaseNetworkKey = (selected: string): string => {
  const key = normalizeKey(selected);
  if (key === MTN_BUNDLES_KEY) return "mtn";
  if (key === MTN_EXPRESS_BUNDLES_KEY) return "mtn_express";
  return selected;
};

const baseOf = (key: string): MtnBaseNetwork | null => {
  if (key === "mtn" || key === MTN_BUNDLES_KEY) return "mtn";
  if (key === "mtn_express" || key === MTN_EXPRESS_BUNDLES_KEY) return "mtn_express";
  return null;
};

/** True when the selection belongs to the MTN or MTN Express tab (including its sub-tabs). */
export const isMtnFamilySelection = (selected: string): boolean => {
  const key = normalizeKey(selected);
  return baseOf(key) !== null || key === "mtn_special" || key === "mtn_express_special" || key === MTN_INSTANT_KEY || key === "mtn_bmi";
};

/**
 * Maps the selected network to the network whose packages must be listed.
 * - While MTN Instant has a sellable package, the base tab (mtn, mtn_express) defaults to it.
 *   The explicit bundles key lists the normal bundles, unless all of them are off.
 * - While MTN Instant has none, everything works as before: the base tab lists the normal bundles.
 * - The special tab keys (mtn_special, mtn_express_special) list whichever special product is on offer.
 */
export const resolveSelectedNetwork = (selected: string, packages: PackageLike[] | null | undefined): string => {
  const key = normalizeKey(selected);
  const base = baseOf(key);
  if (base) {
    if (!hasSellableInstant(packages)) return base;
    if (key === base) return specialKeyFor(base);
    return hasActiveBundles(packages, base) ? base : specialKeyFor(base);
  }
  if (key === MTN_INSTANT_KEY) return "mtn_special";
  return key;
};

const isSpecialListKey = (key: string) => key === "mtn_special" || key === "mtn_express_special";

/**
 * The packages a customer sees for the selected network. Applies the switch-over and the
 * cheap-bundles-off rule, so every page lists MTN Special and MTN Instant the same way.
 */
export const filterPackagesForNetwork = <T extends PackageLike>(
  packages: T[] | null | undefined,
  selected: string,
  matches: (pkgNetwork: string | null | undefined, selected: string) => boolean,
): T[] => {
  const live = applySpecialSwitchOver(packages);
  const effective = resolveSelectedNetwork(selected, packages);
  return live.filter((pkg) => {
    if (isSpecialListKey(effective)) {
      const key = normalizeKey(pkg.network);
      return key === MTN_SPECIAL_KEY || key === MTN_INSTANT_KEY;
    }
    return matches(pkg.network, effective);
  });
};

/**
 * For price-setting lists: the network whose packages are priced. The bundles keys become the real
 * base network, and the Special tab keys become MTN Instant while it is on sale.
 */
export const toPriceNetworkKey = (selected: string, packages: PackageLike[] | null | undefined): string => {
  const key = normalizeKey(selected);
  if (key === "mtn_special" || key === "mtn_express_special") return hasSellableInstant(packages) ? MTN_INSTANT_KEY : MTN_SPECIAL_KEY;
  return toBaseNetworkKey(selected);
};

/** True when the MTN or MTN Express tab should offer the special tab next to the normal bundles. */
export const shouldOfferSpecialTab = (packages: PackageLike[] | null | undefined, _base: MtnBaseNetwork): boolean => {
  const list = packages ?? [];
  if (hasSellableInstant(list)) return true;
  return list.some((pkg) => normalizeKey(pkg.network) === MTN_SPECIAL_KEY && pkg.active === true);
};

/** The Bundles sub-tab: always there as before, but while MTN Instant is on sale only if a normal bundle is on. */
export const shouldOfferBundlesTab = (packages: PackageLike[] | null | undefined, base: MtnBaseNetwork): boolean =>
  !hasSellableInstant(packages) || hasActiveBundles(packages, base);

/**
 * For price and dashboard network lists: MTN Instant is listed only once it has a sellable
 * package, and MTN Special only until then. Every other network is always listed.
 */
export const isSpecialOfferListed = (key: string, packages: PackageLike[] | null | undefined): boolean => {
  const normalized = normalizeKey(key);
  if (normalized === MTN_INSTANT_KEY) return hasSellableInstant(packages);
  if (normalized === MTN_SPECIAL_KEY) return !hasSellableInstant(packages);
  return true;
};

/** Result of one number check, as kept by the checkout screens. */
export type InstantCheckState =
  | { status: "idle" }
  | { status: "checking"; key: string }
  | { status: "passed"; key: string }
  | { status: "blocked"; key: string; code: string; message: string; numbers: string[] }
  | { status: "error"; key: string; message: string };

export const instantCheckKey = (phone: string, sizeGb: number | string | null | undefined): string => `${phone}|${Number(sizeGb)}`;

export const isCheckablePhone = (phone: string): boolean => /^\d{10}$/.test(phone);

type CheckAnswer = { can_buy?: boolean; code?: string; message?: string; numbers?: unknown } | null | undefined;

/** Turns the answer of mtn-instant-check into a state. `error` or a missing answer means the check could not be done. */
export const interpretInstantCheck = (key: string, data: CheckAnswer, error?: unknown): InstantCheckState => {
  if (error && !(data && typeof data === "object" && "can_buy" in data)) {
    return { status: "error", key, message: CHECK_UNAVAILABLE_MESSAGE };
  }
  if (!data || typeof data !== "object") return { status: "error", key, message: CHECK_UNAVAILABLE_MESSAGE };
  if (data.can_buy === true) return { status: "passed", key };
  const numbers = Array.isArray(data.numbers) ? data.numbers.map((n) => String(typeof n === "object" && n ? (n as { phone?: string }).phone ?? "" : n)).filter(Boolean) : [];
  return {
    status: "blocked",
    key,
    code: String(data.code ?? "UNAVAILABLE"),
    message: String(data.message || "This number cannot be used for MTN Instant right now."),
    numbers,
  };
};

/** Buy / Pay may be used only when the check passed for exactly this number and package. */
export const canPayAfterCheck = (state: InstantCheckState, phone: string, sizeGb: number | string | null | undefined): boolean =>
  state.status === "passed" && state.key === instantCheckKey(phone, sizeGb);

/** Bulk: Pay is allowed only when the check passed for exactly this list. */
export const bulkCheckKey = (recipients: Array<{ phone: string; size_gb: number | string }>): string =>
  recipients.map((r) => instantCheckKey(r.phone, r.size_gb)).join(",");

export const canPayBulkAfterCheck = (state: InstantCheckState, recipients: Array<{ phone: string; size_gb: number | string }>): boolean =>
  recipients.length > 0 && state.status === "passed" && state.key === bulkCheckKey(recipients);

export const isNotEligible = (state: InstantCheckState): boolean => state.status === "blocked" && state.code === "NOT_ELIGIBLE";
