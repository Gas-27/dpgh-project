import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ComplaintsApiDocs from "@/components/ComplaintsApiDocs";

describe("ComplaintsApiDocs", () => {
  it("documents the complaints endpoint, error codes and webhook event", () => {
    const { container } = render(<ComplaintsApiDocs />);
    const text = container.textContent ?? "";
    expect(text).toContain("api-complaints");
    expect(text).toContain("ORDER_NOT_DELIVERED");
    expect(text).toContain("REGISTRATION_NOT_COMPLETED");
    expect(text).toContain("complaint.updated");
  });
});
