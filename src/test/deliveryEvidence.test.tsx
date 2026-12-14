import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { DeliveryEvidence } from "@/components/DeliveryEvidence";

const BASE = "https://uloaiqmknsrknqikbmtb.supabase.co/storage/v1/object/public/complaint-evidence/";

describe("DeliveryEvidence", () => {
  it("renders nothing for an empty array", () => {
    const { container } = render(<DeliveryEvidence evidence={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders nothing for undefined", () => {
    const { container } = render(<DeliveryEvidence evidence={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renders the button for one valid item", () => {
    render(
      <DeliveryEvidence
        evidence={[{ id: "1", type: "image", url: `${BASE}complaint/abc/1.png`, added_at: "2026-12-13T14:43:13Z" }]}
      />,
    );
    expect(screen.getByText("View delivery evidence (1)")).toBeInTheDocument();
  });

  it("ignores items that are not on our storage", () => {
    const { container } = render(
      <DeliveryEvidence evidence={[{ id: "1", type: "image", url: "https://www.tsk05.net/api/evidence/1" }]} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
