import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// A server render runs no effects, so each runs as it renders.
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useEffect: (effect: () => void) => void effect(),
}));

import { QueryClientProvider } from "@tanstack/react-query";
import queryClient from "@/lib/queryClient";
import { inFlight } from "@/lib/signingActivity";
import { SignPrompt } from "./SignedWrite";

const render = (pending: boolean) =>
  renderToStaticMarkup(
    <QueryClientProvider client={queryClient}>
      <SignPrompt signing="the statement" pending={pending} />
    </QueryClientProvider>
  );

describe("SignPrompt", () => {
  it("registers the write in flight while it is pending, so another press waits for it", () => {
    expect(inFlight()).toBe(false);
    render(true);
    expect(inFlight()).toBe(true);
  });
});
