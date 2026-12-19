import { apiPrefix as api, Value_Kind, type PaperSigned, type Publication } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { createFake } from "../src/features/workbench/fake/fake";
import { serveFake } from "../src/features/workbench/fake/serve";
import { COUNT_TITLES, SPEC, computedCountsFixture } from "../src/features/workbench/your-data/computedFixtures";
import { expect, test } from "./app";

test.use({ signedIn: true, viewport: { width: 1440, height: 900 } });

const paper = (id: string, title: string): PaperSigned => ({
  id,
  recorded: "2026-01-02T00:00:00Z",
  content: { topicId: "t1", publicationId: `pub-${id}` },
  publication: { id: `pub-${id}`, recorded: "2026-01-01T00:00:00Z", identifiers: [], title, journal: "", published: "2021", abstract: "", authors: [] } satisfies Publication,
});

const term = (id: string, printed: string) => ({ kind: Value_Kind.Term, text: "", number: "", flag: false, missing: "", term: { vocabulary: "arm.outcome", id, printed } });

/** p2 and p5 hold an outcome the question does not keep, p1's code is pending, and nobody is left out. */
async function open(page: Page) {
  const fixture = computedCountsFixture({ mode: "stated" });
  fixture.results = fixture.results.map((result) => ({
    ...result,
    rows: result.rows.map((row) => {
      const outcome = (value: ReturnType<typeof term>) => ({ ...row, cells: row.cells.map((cell) => (cell.field === "outcome" ? { ...cell, values: [value] } : cell)) });
      if (result.paperId === "p2" || result.paperId === "p5") return outcome(term("outcome-2", "outcome-2"));
      if (result.paperId === "p1") return outcome(term("", "mild rash"));
      return row;
    }),
  }));
  fixture.specs = fixture.specs.map((spec) => ({ ...spec, comparability: spec.comparability && { ...spec.comparability, exclusions: [] } }));
  const fake = createFake({ fixture });
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: Object.entries(COUNT_TITLES).map(([id, title]) => paper(id, title)) }) }),
  );
  await serveFake(page, fake);
  await page.goto(`/topics/t1/topic-workbench/${SPEC}`);
  const studies = page.getByRole("region", { name: "Studies" });
  await expect(studies.getByText("answer a different question")).toBeVisible();
  return { fake, studies };
}

const latest = (fake: ReturnType<typeof createFake>) => fake.state().specs.filter((s) => s.id === SPEC).at(-1)!;

test("the studies that no longer fit are marked and counted, and one with a pending code has no value, apart", async ({ page }) => {
  const { studies } = await open(page);
  await expect(studies).toContainText("2 studies answer a different question");
  await expect(studies.getByText("No longer fits")).toHaveCount(2);
  await expect(studies.getByText("Both groups: Outcome is outcome-2, and the question keeps outcome-1.").first()).toBeVisible();
  await expect(studies).toContainText("1 of 4 studies has no value in outcome");
  await expect(studies).toContainText('Its code is pending: the paper printed "mild rash".');
  await expect(studies).toContainText("The app cannot tell whether they fit, so they stay in until you leave them out");
});

test("Leave out these 2 writes once, with both studies, and removes nothing before", async ({ page }) => {
  const { fake, studies } = await open(page);
  const before = latest(fake);
  expect(before.comparability!.studies).toHaveLength(4);
  await studies.getByRole("button", { name: "Leave out these 2" }).click();
  await expect(studies.getByText("answer a different question")).toBeHidden();
  const after = latest(fake);
  expect(after.revision).toBe(before.revision + 1);
  expect(after.comparability!.exclusions.map((e) => e.paperId).sort()).toEqual(["p2", "p5"]);
  expect(after.comparability!.studies).toHaveLength(4);
});

test.describe("a refused leave out", () => {
  test.use({ tolerated: [`${api}/topic/t1/analysis-spec/${SPEC}`] });

  test("says what a refused write says, and leaves the studies in", async ({ page }) => {
    const { fake, studies } = await open(page);
    await page.route(`**${api}/topic/t1/analysis-spec/${SPEC}`, (route) =>
      route.request().method() === "POST"
        ? route.fulfill({ status: 422, contentType: "application/json", body: JSON.stringify({ error: "Refused.", code: "invalid_content" }) })
        : route.fallback(),
    );
    await studies.getByRole("button", { name: "Leave out these 2" }).click();
    await expect(studies).toContainText("The change was not saved: Refused.");
    expect(latest(fake).comparability!.exclusions).toHaveLength(0);
  });
});
