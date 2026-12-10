import { expect, it, vi } from "vitest";

const { getDocument, GlobalWorkerOptions } = vi.hoisted(() => ({
  getDocument: vi.fn(),
  GlobalWorkerOptions: { workerSrc: "" },
}));
vi.mock("pdfjs-dist", () => ({
  getDocument,
  GlobalWorkerOptions,
  version: "1.2.3",
}));

import { openPdf } from "./openPdf";

it("starts pdf.js's worker from the app's origin, at its version's path", () => {
  expect(GlobalWorkerOptions.workerSrc).toBe(
    "/assets/pdfjs-1.2.3/pdf.worker.min.mjs"
  );
});

it("opens a PDF with its image decoders on the app's origin", () => {
  openPdf("/papers/p.pdf");

  expect(getDocument).toHaveBeenCalledWith({
    url: "/papers/p.pdf",
    wasmUrl: "/assets/pdfjs-1.2.3/wasm/",
  });
});
