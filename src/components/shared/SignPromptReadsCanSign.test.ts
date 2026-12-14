import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const src = join(import.meta.dirname, "../..");

/** Every `.tsx` under `src` but tests and `SignedWrite.tsx`, which defines `SignPrompt`. */
const sources = (readdirSync(src, { recursive: true, encoding: "utf8" }) as string[])
  .filter((file) => file.endsWith(".tsx") && !/\.test\.tsx$/.test(file) && !file.endsWith("SignedWrite.tsx"))
  .map((file) => ({ file: relative(src, join(src, file)), text: readFileSync(join(src, file), "utf8") }));

describe("signed write controls", () => {
  it("each read useCanSign wherever they render SignPrompt", () => {
    const unguarded = sources
      .filter(({ text }) => /<SignPrompt\b/.test(text) && !/\buseCanSign\(/.test(text))
      .map(({ file }) => file);
    expect(unguarded, "render <SignPrompt> without calling useCanSign(): disable the submit with it").toEqual([]);
  });

  // `VoteDialog` and `ProposeStatementDialog` pass `signing` with #105.
  it("each name the record they sign wherever they render SignPrompt", () => {
    const unnamed = sources
      .filter(({ file, text }) => /<SignPrompt\b(?![^>]*\bsigning=)/.test(text) && !file.includes("consensus-statements"))
      .map(({ file }) => file);
    expect(unnamed, "render <SignPrompt> without signing=: name the record its prompt signs").toEqual([]);
  });
});
