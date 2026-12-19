import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BLANK_REASON_MESSAGE } from "@/features/extraction";
import { RemovalPanel, type RemovalPanelProps } from "./RemovalDialog";

function panel(props: Partial<RemovalPanelProps> = {}) {
  return renderToStaticMarkup(
    <RemovalPanel
      subject="3 papers"
      summary="12 of 34 papers stay approved."
      reason=""
      onReasonChange={() => undefined}
      error={null}
      pending={false}
      nothingToRemove={false}
      onConfirm={() => undefined}
      onCancel={() => undefined}
      {...props}
    />
  );
}

describe("the removal dialog's panel", () => {
  it("asks for a required reason and names what leaves the approved version", () => {
    const html = panel();
    expect(html).toContain("Remove 3 papers from the approved version. 12 of 34 papers stay approved.");
    expect(html).toContain("Reason (required)");
    expect(html).toContain("Remove 3 papers</button>");
    expect(html).toContain("Cancel");
  });

  it("keeps the typed reason beside a stale-save message", () => {
    const html = panel({ reason: "Duplicate cohort", error: "Dana saved a newer approved version (revision 4)." });
    expect(html).toContain("Duplicate cohort");
    expect(html).toContain('role="alert"');
    expect(html).toContain("Dana saved a newer approved version (revision 4).");
  });

  it("marks a blank reason invalid", () => {
    expect(panel({ error: BLANK_REASON_MESSAGE })).toContain('aria-invalid="true"');
  });

  it("is busy and refuses a second press while the save is pending, and when nothing is left to remove", () => {
    expect(panel({ pending: true })).toContain('aria-busy="true"');
    expect(panel({ pending: true })).toContain('aria-disabled="true"');
    expect(panel({ nothingToRemove: true })).toContain('aria-disabled="true"');
    expect(panel()).not.toContain('aria-disabled="true"');
  });
});
