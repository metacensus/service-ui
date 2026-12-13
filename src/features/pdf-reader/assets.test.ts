import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { pdfAssetsBase } from "./assets";

const version = (from: NodeRequire) =>
  JSON.parse(readFileSync(from.resolve("pdfjs-dist/package.json"), "utf8"))
    .version;

describe("pdfAssetsBase", () => {
  it("names the pdfjs-dist version library-ui's assets came from, which is the app's", () => {
    const app = createRequire(import.meta.url);
    const worker = app.resolve(
      "@metacensus/library-ui/pdf-assets/pdf.worker.min.mjs",
    );
    const library = createRequire(
      path.join(path.dirname(worker), "../../package.json"),
    );
    expect(pdfAssetsBase).toBe(`/assets/pdfjs-${version(library)}/`);
    expect(version(app)).toBe(version(library));
  });
});
