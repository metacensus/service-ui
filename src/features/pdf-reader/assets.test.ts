import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

import { pdfAssetsBase } from "./assets";

describe("pdfAssetsBase", () => {
  it("names the installed pdf.js version", () => {
    const { version } = JSON.parse(
      readFileSync(
        createRequire(import.meta.url).resolve("pdfjs-dist/package.json"),
        "utf8"
      )
    );
    expect(pdfAssetsBase).toBe(`/assets/pdfjs-${version}/`);
  });
});
