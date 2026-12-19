import { apiPrefix as api, type PaperSigned, type Publication } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { createFake } from "../src/features/workbench/fake/fake";
import type { Fixture } from "../src/features/workbench/fake/fixtures";
import { serveFake } from "../src/features/workbench/fake/serve";
import { SPEC, TITLES, uncountedFixture } from "../src/features/workbench/studies/fixtures";
import { axe, expect, test } from "./app";

test.use({ signedIn: true, viewport: { width: 1440, height: 900 }, tolerated: [`${api}/topic/t1/analysis-spec/${SPEC}/confirmation`] });

const paper = (id: string, title: string): PaperSigned => ({
  id,
  recorded: "2026-01-02T00:00:00Z",
  content: { topicId: "t1", publicationId: `pub-${id}` },
  publication: { id: `pub-${id}`, recorded: "2026-01-01T00:00:00Z", identifiers: [], title, journal: "", published: "2021", abstract: "", authors: [] } satisfies Publication,
});

/** The studies fixture with two count fields, `n_events` computed by a rule, and a selection that names them. */
const withCounts = (includeDerived: boolean): Fixture => {
  const base = uncountedFixture();
  const count = (name: string, mode: string) => ({ ...base.runs[0]!.frames[0]!.entities[0]!.fields[0]!, name, type: "integer", mode, vocabulary: "", required: false });
  return {
    ...base,
    runs: base.runs.map((run) => ({
      ...run,
      frames: run.frames.map((frame) => ({
        ...frame,
        entities: frame.entities.map((entity) => ({ ...entity, fields: [...entity.fields, count("n_events", "computed"), count("n_total", "stated")] })),
      })),
    })),
    specs: base.specs.map((spec) => ({ ...spec, selection: spec.selection && { ...spec.selection, includeDerived, counts: { events: "n_events", total: "n_total" } } })),
  };
};

async function open(page: Page, fixture: Fixture) {
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: Object.entries(TITLES).map(([id, title]) => paper(id, title)) }) }),
  );
  await serveFake(page, createFake({ fixture, uncounted: true }));
  await page.goto(`/topics/t1/topic-workbench/${SPEC}`);
  await expect(page.getByRole("heading", { name: "Studies", level: 2 })).toBeVisible();
  return page.getByRole("region", { name: "Studies" });
}

test("a computed count leaves every study out, and the page says which count and what to change", async ({ page }, info) => {
  const studies = await open(page, withCounts(false));
  await expect(studies.getByText("Every study is left out by its count.")).toBeVisible();
  const note = studies.getByRole("note");
  await expect(note).toContainText("the events count (n_events) is computed by a rule");
  await expect(note).toContainText('set Values to "Reported and derived" or choose other Counts.');
  await expect(studies.getByText("The events count (n_events) is computed by a rule").first()).toBeVisible();
  await expect(studies.getByText("No row matches these filters")).toHaveCount(0);
  // Only p5, whose rows the filters drop, can still be left out by hand.
  await expect(studies.getByRole("button", { name: `Leave out ${TITLES.p1}` })).toHaveCount(0);
  await expect(studies.getByRole("button", { name: `Leave out ${TITLES.p5}` })).toBeVisible();
  await expect(page.getByRole("region", { name: "Your data" }).getByRole("button", { name: /Values Reported$/ })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
  await studies.screenshot({ path: `/private/tmp/claude-502/s/070367460507/scratchpad/computed-counts/every-study-${info.project.name}.png` });
});

test("with derived values included the studies read as they did", async ({ page }) => {
  const studies = await open(page, withCounts(true));
  await expect(studies.getByText("4 rows match these filters.")).toBeVisible();
  await expect(studies.getByText("computed by a rule")).toHaveCount(0);
});
