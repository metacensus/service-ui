import { useToast } from "@metacensus/library-ui";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import Providers from "./providers";

function Raiser() {
  useToast();
  return <p>ready</p>;
}

describe("Providers", () => {
  it("serves library-ui's useToast to its children", () => {
    expect(
      renderToStaticMarkup(
        <Providers>
          <Raiser />
        </Providers>
      )
    ).toContain("ready");
  });
});
