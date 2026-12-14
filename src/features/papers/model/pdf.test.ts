import { describe, expect, it } from "vitest";
import { pdfError } from "./pdf";

const file = (name: string, type: string, size = 1) => new File([new Uint8Array(size)], name, { type });

describe("pdfError", () => {
  it("takes no file, or one PDF", () => {
    expect(pdfError([])).toBeUndefined();
    expect(pdfError([file("paper.pdf", "application/pdf")])).toBeUndefined();
    expect(pdfError([file("paper.PDF", "")])).toBeUndefined();
  });

  it("says one file is accepted when several are dropped, though each is a PDF", () => {
    expect(pdfError([file("a.pdf", "application/pdf"), file("b.pdf", "application/pdf")])).toBe(
      "One file is accepted. Choose a single PDF.",
    );
  });

  it("names a file that is not a PDF, or too large", () => {
    expect(pdfError([file("notes.txt", "text/plain")])).toBe("The file must be a PDF.");
    expect(pdfError([file("big.pdf", "application/pdf", 32 * 1024 * 1024 + 1)])).toBe(
      "The file is larger than 32 MiB.",
    );
  });
});
