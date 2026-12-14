import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const apiFirstRows = [
  { network_key: "mtn", primary_provider_key: "tsk", fallback_provider_key: "dakazina", enabled: false, apply_to: "api", updated_at: "2026-12-05T10:00:00Z" },
  { network_key: "mtn_express", primary_provider_key: "tsk", fallback_provider_key: "ghdataconnect", enabled: true, apply_to: "site", updated_at: "2026-12-05T11:00:00Z" },
  { network_key: "telecel", primary_provider_key: "tsk", fallback_provider_key: null, enabled: false, apply_to: "both", updated_at: "2026-12-05T12:00:00Z" },
];

const routeRows = [
  { id: "r1", network_key: "telecel", flow: "purchase", provider_key: "maptech", enabled: true, updated_at: "2026-12-05T10:00:00Z" },
  { id: "r2", network_key: "mtn_bmi", flow: "fulfillment", provider_key: "some_unlisted_provider", enabled: true, updated_at: "2026-12-05T10:00:00Z" },
];

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from, rpc } }));

import NetworkProviderRoutingAdmin from "@/components/NetworkProviderRoutingAdmin";

function mockTables() {
  from.mockImplementation((table: string) => {
    const data = table === "network_api_first_routes" ? apiFirstRows : table === "network_provider_routes" ? routeRows : [];
    const chain: Record<string, unknown> = {};
    chain.order = () => chain;
    chain.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve);
    return { select: () => chain };
  });
}

async function renderCard() {
  render(<NetworkProviderRoutingAdmin />);
  await screen.findByLabelText("MTN TSK first enabled");
}

async function choose(triggerLabel: string, optionName: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: triggerLabel }), { key: "ArrowDown" });
  fireEvent.click(await screen.findByRole("option", { name: optionName }));
}

describe("Network routing - TSK first card and provider catalog", () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.setPointerCapture = () => {};
    Element.prototype.releasePointerCapture = () => {};
    Element.prototype.scrollIntoView = () => {};
  });

  beforeEach(() => {
    rpc.mockReset();
    mockTables();
    rpc.mockImplementation((_fn: string, args: Record<string, unknown>) =>
      Promise.resolve({
        data: [{ network_key: args.p_network_key, primary_provider_key: "tsk", fallback_provider_key: args.p_fallback_provider_key, enabled: args.p_enabled, apply_to: args.p_apply_to, updated_at: "2026-12-05T13:00:00Z" }],
        error: null,
      }),
    );
  });

  it("shows MTN, MTN Express and Telecel rows loaded from network_api_first_routes", async () => {
    await renderCard();
    expect(from).toHaveBeenCalledWith("network_api_first_routes");

    expect(screen.getByLabelText("MTN TSK first enabled")).not.toBeChecked();
    expect(screen.getByLabelText("MTN Express TSK first enabled")).toBeChecked();
    expect(screen.getByLabelText("Telecel TSK first enabled")).not.toBeChecked();

    expect(screen.getByRole("combobox", { name: "MTN fallback provider" })).toHaveTextContent("Dakazina");
    expect(screen.getByRole("combobox", { name: "MTN Express fallback provider" })).toHaveTextContent("GH Data Connect");
    expect(screen.getByRole("combobox", { name: "Telecel fallback provider" })).toHaveTextContent("Normal route for this network");

    expect(screen.getByRole("combobox", { name: "MTN applies to" })).toHaveTextContent("API orders only");
    expect(screen.getByRole("combobox", { name: "MTN Express applies to" })).toHaveTextContent("Site orders only");
    expect(screen.getByRole("combobox", { name: "Telecel applies to" })).toHaveTextContent("API + site orders");
  });

  it("toggling the MTN switch saves through the RPC with the row's current values", async () => {
    await renderCard();
    fireEvent.click(screen.getByLabelText("MTN TSK first enabled"));
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("admin_set_api_first_route", {
        p_network_key: "mtn",
        p_enabled: true,
        p_primary_provider_key: "tsk",
        p_fallback_provider_key: "dakazina",
        p_apply_to: "api",
      }),
    );
    await waitFor(() => expect(screen.getByLabelText("MTN TSK first enabled")).toBeChecked());
  });

  it("choosing the normal route sends a null fallback", async () => {
    await renderCard();
    await choose("MTN fallback provider", "Normal route for this network");
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("admin_set_api_first_route", {
        p_network_key: "mtn",
        p_enabled: false,
        p_primary_provider_key: "tsk",
        p_fallback_provider_key: null,
        p_apply_to: "api",
      }),
    );
  });

  it("choosing API + site orders sends apply_to both", async () => {
    await renderCard();
    await choose("MTN applies to", "API + site orders");
    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("admin_set_api_first_route", {
        p_network_key: "mtn",
        p_enabled: false,
        p_primary_provider_key: "tsk",
        p_fallback_provider_key: "dakazina",
        p_apply_to: "both",
      }),
    );
  });

  it("renders a route on maptech as Maptech, and unknown providers by raw key", async () => {
    await renderCard();
    const telecelRow = screen.getAllByRole("cell", { name: "Telecel" })[0].closest("tr") as HTMLElement;
    await waitFor(() => expect(within(telecelRow).getAllByRole("combobox")[0]).toHaveTextContent("Maptech"));

    const bmiRow = screen.getByRole("cell", { name: "MTN BMI" }).closest("tr") as HTMLElement;
    expect(within(bmiRow).getAllByRole("combobox")[1]).toHaveTextContent("some_unlisted_provider");
  });
});
