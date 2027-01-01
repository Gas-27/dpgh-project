import { describe, expect, it } from "vitest";
import {
  applySpecialSwitchOver,
  bulkCheckKey,
  canPayAfterCheck,
  canPayBulkAfterCheck,
  filterPackagesForNetwork,
  getSpecialOfferKey,
  hasActiveBundles,
  instantCheckKey,
  interpretInstantCheck,
  isMtnFamilySelection,
  resolveSelectedNetwork,
  shouldOfferBundlesTab,
  shouldOfferSpecialTab,
  toPriceNetworkKey,
} from "@/lib/mtnInstant";
import { getNetworkFamily, packageMatchesNetwork } from "@/lib/networkConfig";

const pkg = (network: string, size_gb: number, active: boolean, price = 5) => ({ network, size_gb, active, price });

const special = [pkg("mtn_special", 1, true), pkg("mtn_special", 2, true)];
const instantOff = [pkg("mtn_instant", 1, false), pkg("mtn_instant", 2, false)];
const instantOn = [pkg("mtn_instant", 1, true), pkg("mtn_instant", 2, false)];
const bundlesOn = [pkg("mtn", 1, true), pkg("mtn_express", 1, true)];
const bundlesOff = [pkg("mtn", 1, false), pkg("mtn_express", 1, false)];

describe("switch-over", () => {
  it("keeps MTN Special while every MTN Instant package is off", () => {
    const all = [...bundlesOn, ...special, ...instantOff];
    expect(getSpecialOfferKey(all)).toBe("mtn_special");
    const shown = applySpecialSwitchOver(all);
    expect(shown.some((p) => p.network === "mtn_special")).toBe(true);
    expect(shown.some((p) => p.network === "mtn_instant")).toBe(false);
  });

  it("does not treat a zero-priced active MTN Instant package as live", () => {
    const all = [...special, pkg("mtn_instant", 1, true, 0)];
    expect(getSpecialOfferKey(all)).toBe("mtn_special");
  });

  it("replaces MTN Special once one MTN Instant package is active", () => {
    const all = [...bundlesOn, ...special, ...instantOn];
    expect(getSpecialOfferKey(all)).toBe("mtn_instant");
    const shown = applySpecialSwitchOver(all);
    expect(shown.some((p) => p.network === "mtn_special")).toBe(false);
    expect(shown.filter((p) => p.network === "mtn_instant")).toHaveLength(1);
  });

  it("lists MTN Instant under both the MTN and MTN Express special tabs", () => {
    const all = [...bundlesOn, ...special, ...instantOn];
    for (const tab of ["mtn_special", "mtn_express_special"]) {
      const shown = filterPackagesForNetwork(all, tab, packageMatchesNetwork);
      expect(shown.map((p) => p.network)).toEqual(["mtn_instant"]);
    }
  });

  it("offers the special tab only while there is something to sell", () => {
    expect(shouldOfferSpecialTab(bundlesOn, "mtn")).toBe(false);
    expect(shouldOfferSpecialTab([...bundlesOn, ...special], "mtn")).toBe(true);
    expect(shouldOfferSpecialTab([...bundlesOn, ...instantOn], "mtn_express")).toBe(true);
  });
});

describe("Instant and Bundles sub-tabs", () => {
  const networksOf = (all: ReturnType<typeof pkg>[], selected: string) =>
    filterPackagesForNetwork(all, selected, packageMatchesNetwork).map((p) => `${p.network}:${p.active}`);

  it("MTN all off: two sub-tabs, Instant is the default, Bundles lists the switched-off packages", () => {
    const all = [pkg("mtn", 1, false), pkg("mtn", 2, false), pkg("mtn_express", 1, true), ...special, ...instantOn];
    expect(shouldOfferSpecialTab(all, "mtn")).toBe(true);
    expect(shouldOfferBundlesTab(all, "mtn")).toBe(true);
    expect(hasActiveBundles(all, "mtn")).toBe(false);
    expect(resolveSelectedNetwork("mtn", all)).toBe("mtn_special");
    expect(networksOf(all, "mtn")).toEqual(["mtn_instant:true"]);
    expect(resolveSelectedNetwork("mtn_bundles", all)).toBe("mtn");
    expect(networksOf(all, "mtn_bundles")).toEqual(["mtn:false", "mtn:false"]);
  });

  it("MTN Express partly on: the bundles are the default, Instant stays selectable", () => {
    const all = [pkg("mtn", 1, false), pkg("mtn_express", 1, true), pkg("mtn_express", 2, false), ...instantOn];
    expect(shouldOfferSpecialTab(all, "mtn_express")).toBe(true);
    expect(shouldOfferBundlesTab(all, "mtn_express")).toBe(true);
    expect(hasActiveBundles(all, "mtn_express")).toBe(true);
    expect(resolveSelectedNetwork("mtn_express", all)).toBe("mtn_express");
    expect(networksOf(all, "mtn_express")).toEqual(["mtn_express:true", "mtn_express:false"]);
    expect(resolveSelectedNetwork("mtn_express_bundles", all)).toBe("mtn_express");
    expect(networksOf(all, "mtn_express_bundles")).toEqual(["mtn_express:true", "mtn_express:false"]);
    expect(resolveSelectedNetwork("mtn_express_special", all)).toBe("mtn_express_special");
    expect(networksOf(all, "mtn_express_special")).toEqual(["mtn_instant:true"]);
  });

  it("both on: the bundles are the default for both networks, Instant stays selectable", () => {
    const all = [pkg("mtn", 1, true), pkg("mtn", 2, false), pkg("mtn_express", 1, true), ...instantOn];
    expect(resolveSelectedNetwork("mtn", all)).toBe("mtn");
    expect(resolveSelectedNetwork("mtn_express", all)).toBe("mtn_express");
    expect(resolveSelectedNetwork("mtn_bundles", all)).toBe("mtn");
    expect(networksOf(all, "mtn")).toEqual(["mtn:true", "mtn:false"]);
    expect(networksOf(all, "mtn_express")).toEqual(["mtn_express:true"]);
    expect(networksOf(all, "mtn_special")).toEqual(["mtn_instant:true"]);
    expect(networksOf(all, "mtn_express_special")).toEqual(["mtn_instant:true"]);
    expect(shouldOfferBundlesTab(all, "mtn")).toBe(true);
  });

  it("while the packages are still loading the default is not switched to Instant", () => {
    for (const loading of [undefined, null, []]) {
      expect(resolveSelectedNetwork("mtn", loading)).toBe("mtn");
      expect(resolveSelectedNetwork("mtn_express", loading)).toBe("mtn_express");
    }
    const loaded = [pkg("mtn", 1, false), ...instantOn];
    expect(resolveSelectedNetwork("mtn", loaded)).toBe("mtn_special");
  });

  it("an explicit MTN Instant key keeps working whatever the bundles are", () => {
    const all = [pkg("mtn", 1, true), ...instantOn];
    expect(resolveSelectedNetwork("mtn_instant", all)).toBe("mtn_special");
    expect(networksOf(all, "mtn_instant")).toEqual(["mtn_instant:true"]);
    expect(getNetworkFamily("mtn_instant")).toBe("mtn");
  });

  it("Instant off: works as before, the base key lists the normal bundles", () => {
    const all = [...bundlesOff, ...instantOff, ...special];
    expect(shouldOfferBundlesTab(all, "mtn")).toBe(true);
    expect(resolveSelectedNetwork("mtn", all)).toBe("mtn");
    expect(resolveSelectedNetwork("mtn_bundles", all)).toBe("mtn");
    expect(networksOf(all, "mtn")).toEqual(["mtn:false"]);
  });

  it("the bundles keys never become a package network", () => {
    const all = [pkg("mtn", 1, false), ...instantOn];
    for (const key of ["mtn_bundles", "mtn_express_bundles"]) {
      expect(resolveSelectedNetwork(key, all)).not.toMatch(/bundles/);
    }
  });
});

describe("pay is disabled unless can_buy is true", () => {
  const key = instantCheckKey("0240000000", 1);

  it("passes only for can_buy true", () => {
    const passed = interpretInstantCheck(key, { can_buy: true });
    expect(canPayAfterCheck(passed, "0240000000", 1)).toBe(true);
  });

  it("stays disabled for NOT_ELIGIBLE and other failures", () => {
    const blocked = interpretInstantCheck(key, { can_buy: false, code: "NOT_ELIGIBLE", message: "Try again in 2 weeks", numbers: ["0240000000"] });
    expect(blocked.status).toBe("blocked");
    expect(canPayAfterCheck(blocked, "0240000000", 1)).toBe(false);
    const other = interpretInstantCheck(key, { can_buy: false, code: "UNAVAILABLE", message: "Off" });
    expect(canPayAfterCheck(other, "0240000000", 1)).toBe(false);
  });

  it("stays disabled when the check errored or gave no answer", () => {
    expect(canPayAfterCheck(interpretInstantCheck(key, null, new Error("x")), "0240000000", 1)).toBe(false);
    expect(canPayAfterCheck(interpretInstantCheck(key, undefined), "0240000000", 1)).toBe(false);
    expect(canPayAfterCheck({ status: "idle" }, "0240000000", 1)).toBe(false);
    expect(canPayAfterCheck({ status: "checking", key }, "0240000000", 1)).toBe(false);
  });

  it("does not accept a truthy value that is not exactly true", () => {
    expect(canPayAfterCheck(interpretInstantCheck(key, { can_buy: "true" as unknown as boolean }), "0240000000", 1)).toBe(false);
  });

  it("requires the same number and package the check was run for", () => {
    const passed = interpretInstantCheck(key, { can_buy: true });
    expect(canPayAfterCheck(passed, "0241111111", 1)).toBe(false);
    expect(canPayAfterCheck(passed, "0240000000", 2)).toBe(false);
  });

  it("applies the same rule to a bulk list", () => {
    const list = [{ phone: "0240000000", size_gb: 1 }, { phone: "0241111111", size_gb: 2 }];
    const key2 = bulkCheckKey(list);
    expect(canPayBulkAfterCheck(interpretInstantCheck(key2, { can_buy: true }), list)).toBe(true);
    expect(canPayBulkAfterCheck(interpretInstantCheck(key2, { can_buy: false, code: "NOT_ELIGIBLE", numbers: ["0241111111"] }), list)).toBe(false);
    expect(canPayBulkAfterCheck(interpretInstantCheck(key2, { can_buy: true }), [list[0]])).toBe(false);
    expect(canPayBulkAfterCheck(interpretInstantCheck(key2, { can_buy: true }), [])).toBe(false);
  });
});

const listed = (all: ReturnType<typeof pkg>[], key: string) =>
  filterPackagesForNetwork(all, key, packageMatchesNetwork).map((p) => `${p.network}:${p.size_gb}`);

describe("default sub-tab: the bundles while on sale, MTN Instant when every bundle is off", () => {
  // MTN: every normal bundle off. MTN Express: one bundle on, one off.
  const partlyOn = [
    pkg("mtn", 1, false),
    pkg("mtn", 2, false),
    pkg("mtn_express", 1, true),
    pkg("mtn_express", 2, false),
    ...instantOn,
  ];

  it("MTN all off: both the Instant tab and the Bundles tab are offered", () => {
    expect(shouldOfferSpecialTab(partlyOn, "mtn")).toBe(true);
    expect(shouldOfferBundlesTab(partlyOn, "mtn")).toBe(true);
  });

  it("MTN all off: opening or tapping MTN lists MTN Instant straight away", () => {
    expect(listed(partlyOn, "mtn")).toEqual(["mtn_instant:1"]);
    expect(listed(partlyOn, "mtn_special")).toEqual(["mtn_instant:1"]);
  });

  it("MTN all off: the default hides the switched-off bundles, the Bundles tab lists them", () => {
    expect(listed(partlyOn, "mtn").some((k) => k.startsWith("mtn:"))).toBe(false);
    expect(listed(partlyOn, "mtn_bundles")).toEqual(["mtn:1", "mtn:2"]);
    expect(resolveSelectedNetwork("mtn_bundles", partlyOn)).toBe("mtn");
  });

  it("MTN Express partly on: the bundles are the default, Instant stays selectable", () => {
    expect(shouldOfferSpecialTab(partlyOn, "mtn_express")).toBe(true);
    expect(shouldOfferBundlesTab(partlyOn, "mtn_express")).toBe(true);
    expect(listed(partlyOn, "mtn_express")).toEqual(["mtn_express:1", "mtn_express:2"]);
    expect(listed(partlyOn, "mtn_express_special")).toEqual(["mtn_instant:1"]);
  });

  it("MTN Express partly on: a buyer who taps Instant stays on it, and tapping Bundles goes back", () => {
    expect(resolveSelectedNetwork("mtn_express_special", partlyOn)).toBe("mtn_express_special");
    expect(listed(partlyOn, "mtn_express_bundles")).toEqual(["mtn_express:1", "mtn_express:2"]);
    expect(resolveSelectedNetwork("mtn_express_bundles", partlyOn)).toBe("mtn_express");
  });

  it("both on: the bundles are the default for MTN and MTN Express, Instant stays selectable", () => {
    expect(shouldOfferBundlesTab(bundlesOn, "mtn")).toBe(true);
    const all = [...bundlesOn, ...instantOn];
    expect(listed(all, "mtn")).toEqual(["mtn:1"]);
    expect(listed(all, "mtn_express")).toEqual(["mtn_express:1"]);
    expect(listed(all, "mtn_bundles")).toEqual(["mtn:1"]);
    expect(listed(all, "mtn_express_bundles")).toEqual(["mtn_express:1"]);
    expect(listed(all, "mtn_special")).toEqual(["mtn_instant:1"]);
    expect(listed(all, "mtn_express_special")).toEqual(["mtn_instant:1"]);
  });

  it("MTN Instant off: everything works as before", () => {
    const all = [...bundlesOn, ...special, ...instantOff];
    expect(resolveSelectedNetwork("mtn", all)).toBe("mtn");
    expect(listed(all, "mtn")).toEqual(["mtn:1"]);
    expect(listed(all, "mtn_bundles")).toEqual(["mtn:1"]);
    expect(listed(all, "mtn_express")).toEqual(["mtn_express:1"]);
    expect(shouldOfferBundlesTab(all, "mtn")).toBe(true);
    expect(shouldOfferBundlesTab([...bundlesOff, ...instantOff], "mtn")).toBe(true);
    expect(shouldOfferSpecialTab(bundlesOn, "mtn")).toBe(false);
    expect(listed([...bundlesOff, ...instantOff], "mtn").every((k) => !k.startsWith("mtn_instant"))).toBe(true);
  });
});

describe("bundles keys are page state only", () => {
  it("map to their network family", () => {
    expect(getNetworkFamily("mtn_bundles")).toBe("mtn");
    expect(getNetworkFamily("mtn_express_bundles")).toBe("mtn_express");
    expect(isMtnFamilySelection("mtn_bundles")).toBe(true);
    expect(isMtnFamilySelection("mtn_express_bundles")).toBe(true);
  });

  it("match only the packages of their own network", () => {
    expect(packageMatchesNetwork("mtn", "mtn_bundles")).toBe(true);
    expect(packageMatchesNetwork("mtn_express", "mtn_bundles")).toBe(false);
    expect(packageMatchesNetwork("mtn_express", "mtn_express_bundles")).toBe(true);
    expect(packageMatchesNetwork("mtn", "mtn_express_bundles")).toBe(false);
  });

  it("never become a package network: listed packages keep their own network", () => {
    const all = [...bundlesOn, ...instantOn];
    for (const key of ["mtn", "mtn_bundles", "mtn_express", "mtn_express_bundles", "mtn_special"]) {
      for (const p of filterPackagesForNetwork(all, key, packageMatchesNetwork)) {
        expect(["mtn", "mtn_express", "mtn_instant"]).toContain(p.network);
      }
    }
  });

  it("price lists use the real network, and MTN Instant while it is on sale", () => {
    expect(toPriceNetworkKey("mtn_bundles", instantOn)).toBe("mtn");
    expect(toPriceNetworkKey("mtn_express_bundles", instantOn)).toBe("mtn_express");
    expect(toPriceNetworkKey("mtn_special", instantOn)).toBe("mtn_instant");
    expect(toPriceNetworkKey("mtn_special", instantOff)).toBe("mtn_special");
  });
});
