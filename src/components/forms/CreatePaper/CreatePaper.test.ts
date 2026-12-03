import { ErrorCode } from "react-dropzone";
import { describe, expect, it } from "vitest";
import { droppedFile } from "./CreatePaper";

const pdf = (name: string) =>
  Object.assign(new File(["%PDF"], name, { type: "application/pdf" }), { path: name, relativePath: name });

describe("droppedFile", () => {
  it("attaches a single PDF", () => {
    const paper = pdf("paper.pdf");

    expect(droppedFile([paper], [])).toBe(paper);
  });

  it("attaches neither of two dropped PDFs", () => {
    // react-dropzone 20 accepts the first and rejects the rest as too many.
    const second = pdf("second.pdf");
    const tooMany = { code: ErrorCode.TooManyFiles, message: "Too many files" };

    expect(droppedFile([pdf("first.pdf")], [{ file: second, errors: [tooMany] }])).toBeUndefined();
  });
});
