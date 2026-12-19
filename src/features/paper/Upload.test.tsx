import { ApiError } from "@metacensus/library-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ error: undefined as Error | undefined }));
// A server render runs no press, so a failed one is set on the mutation's result.
vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useMutation: ((options) => {
      const result = actual.useMutation(options);
      return state.error ? { ...result, isError: true, error: state.error } : result;
    }) as typeof actual.useMutation,
  };
});

import { PasskeyError } from "@/lib/passkey";
import { beginPress, markSigned } from "@/lib/signingActivity";
import { Upload } from "./Upload";

const render = () =>
  renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <Upload publicationId="pub1" versions={[]} />
    </QueryClientProvider>
  );

describe("Upload after a press", () => {
  afterEach(() => {
    state.error = undefined;
  });

  it("reads a dismissed prompt as the member's choice: the file is still chosen, and nothing is an alert", () => {
    state.error = new PasskeyError("cancelled");
    const markup = render();
    expect(markup).toContain("Not signed. The file was not uploaded, and it is still chosen.");
    expect(markup).toMatch(/role="alert"[^>]*><\/div>/);
  });

  it("says what was not saved, with the refusal's own words, when the signature was made", () => {
    // The device signed the file; the API refused it after.
    markSigned();
    state.error = new ApiError("POST", "/publication-version/v1/file", 413, "x");
    expect(render()).toMatch(
      /role="alert".*Your signature was made, but the file was not saved\. The file is kept\. The file is larger than 32 MiB\./
    );
  });

  it("says no signature was made when naming the version failed before the device was asked", () => {
    beginPress(false);
    state.error = new ApiError("POST", "/api/publication/pub1/version", 404, "x");
    expect(render()).toMatch(
      /role="alert".*The file was not saved\. The file is kept\. This publication is no longer there\./
    );
    expect(render()).not.toContain("Your signature was made");
  });
});
