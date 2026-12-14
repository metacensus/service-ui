import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Paper } from "../../../../types/Paper";
import { failed, loaded, pending } from "../queryFixtures";
import Papers from "./Papers";

const render = (query = loaded<Paper[]>([])) =>
  renderToStaticMarkup(<Papers papersQuery={query} onBulkImport={() => {}} onSubmit={() => {}} />);

describe("Papers", () => {
  it("is loading while the papers are pending", () => {
    expect(render(pending())).toContain("Loading the papers");
  });

  it("offers a retry when the papers fail", () => {
    const html = render(failed());
    expect(html).toContain("Could not load the papers.");
    expect(html).toContain("Try again");
  });

  it("says when no paper is in", () => {
    expect(render()).toContain("No papers have been submitted");
  });

  it("counts the papers at each status", () => {
    const html = render(loaded([{ id: 1, status: "Being Reviewed" } as Paper, { id: 2, status: "Being Reviewed" } as Paper]));
    expect(html).toMatch(/In review<\/dt><dd[^>]*>2</);
    expect(html).toContain("Bulk import");
    expect(html).toContain("Submit paper");
  });
});
