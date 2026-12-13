import { useToast } from "@metacensus/library-ui";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import Providers from "./providers";

function Consumer() {
  useToast();
  return <p>ready</p>;
}

describe("Providers", () => {
  it("serves library-ui's useToast to its children", () => {
    expect(
      renderToStaticMarkup(
        <Providers>
          <Consumer />
        </Providers>
      )
    ).toContain("ready");
  });
});
