import type { PdfMark } from "@metacensus/library-ui/pdf";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ExtractionWorkspace } from "./ExtractionWorkspace";
import { passage, protocol } from "./fixtures";
import { cite, setValues, type ExtractionValue } from "./model";

// pdf.js needs a browser; the stub lists the marks it is given.
vi.mock("@metacensus/library-ui/pdf", () => ({
  PdfReader: ({ marks }: { marks: PdfMark[] }) => (
    <ul data-testid="reader">
      {marks.map((mark) => (
        <li key={mark.id}>{mark.label}</li>
      ))}
    </ul>
  ),
}));
vi.mock("@/features/pdf-reader", () => ({}));

const render = (values: ExtractionValue[]) =>
  renderToStaticMarkup(
    <ExtractionWorkspace
      protocol={protocol}
      source={{ url: "/paper.pdf", sha256: "abc" }}
      values={values}
      onChange={() => {}}
      producer="user:1"
    />,
  );

describe("ExtractionWorkspace", () => {
  it("renders each element type as its input", () => {
    const html = render([]);
    expect(html).toMatch(/<input[^>]*type="text"[^>]*name="first_author"/);
    expect(html).toMatch(/<input[^>]*type="radio"[^>]*name="design"/);
    expect(html).toMatch(/<textarea[^>]*name="notes"/);
    expect(html).toMatch(/<input[^>]*type="number"[^>]*name="patients_genotyped"/);
    expect(html).toMatch(/<input[^>]*type="date"[^>]*name="enrolment_ended"/);
    expect(html).toMatch(/<input[^>]*type="checkbox"[^>]*name="outcomes"/);
  });

  it("names the required fields with no value", () => {
    expect(render(setValues([], "pelm:author", ["Smith"]))).toContain(
      "Required, with no value: Study design, Patients genotyped.",
    );
  });

  it("shows a citation as a mark and as an excerpt under its field", () => {
    const html = render(cite(setValues([], "pelm:genotyped", ["40"]), "pelm:genotyped", passage("40 patients")));
    expect(html).toContain("<li>Patients genotyped: 40 patients</li>");
    expect(html).toContain("Show in the PDF");
    expect(html).toContain("Remove");
  });
});
