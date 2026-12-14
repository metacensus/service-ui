import { apiPrefix as api, type PaperSigned, type Publication } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { createFake } from "../src/features/workbench/fake/fake";
import { serveFake } from "../src/features/workbench/fake/serve";
import { RESULT_FIELDS } from "../src/features/reviewer-workspace/model/drilldown/fieldMap";
import { SPEC, TITLES, studiesFixture } from "../src/features/workbench/studies/fixtures";
import { axe, expect, test } from "./app";

test.use({ signedIn: true, viewport: { width: 1440, height: 900 }, tolerated: [`${api}/topic/t1/analysis-spec/${SPEC}/confirmation`] });

const paper = (id: string, title: string): PaperSigned => ({
  id,
  recorded: "2026-01-02T00:00:00Z",
  content: { topicId: "t1", publicationId: `pub-${id}` },
  publication: { id: `pub-${id}`, recorded: "2026-01-01T00:00:00Z", identifiers: [], title, journal: "", published: "2021", abstract: "", authors: [] } satisfies Publication,
});

async function open(page: Page, { fixture = studiesFixture(), uncounted = false } = {}) {
  const fake = createFake({ fixture, uncounted });
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: Object.entries(TITLES).map(([id, title]) => paper(id, title)) }) }),
  );
  await serveFake(page, fake);
  await page.goto(`/topics/t1/topic-workbench/${SPEC}`);
  await expect(page.getByRole("heading", { name: "Studies", level: 2 })).toBeVisible();
  return { fake, studies: page.getByRole("region", { name: "Studies" }) };
}

test("the list counts what the revision keeps and draws a row per study, flagging the agent's choices", async ({ page }) => {
  const { studies } = await open(page);

  await expect(studies.getByText("3 studies", { exact: true })).toBeVisible();
  await expect(studies.getByText("Can be pooled")).toBeVisible();
  await expect(studies.getByText("Not confirmed", { exact: true })).toBeVisible();
  const table = studies.getByRole("grid", { name: "Studies" });
  await expect(table.getByRole("row")).toHaveCount(6);
  await expect(table.getByText("1.8 (95% CI 1.1–2.9)")).toBeVisible();
  await expect(table.getByText("Reports the same patients as the second study.")).toBeVisible();
  await expect(studies.getByRole("img", { name: "Agent's choice" })).toHaveCount(2);
  await expect(studies.getByText("The larger of the paper's two rows.")).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a row expands in place to its candidate rows, the values as printed and the quote they rest on", async ({ page }) => {
  const { studies } = await open(page);

  await studies.getByRole("button", { name: `Expand ${TITLES.p1}` }).click();
  const band = studies.getByRole("region", { name: `Data drawn from ${TITLES.p1}` });
  await expect(band.getByText("Not used: Another row stands for its study")).toBeVisible();
  await expect(band.getByText("Printed in the paper").first()).toBeVisible();
  await expect(band.getByText("The odds ratio was 1.8", { exact: false })).toBeVisible();
  const table = (await studies.getByRole("grid", { name: "Studies" }).boundingBox())!;
  expect((await band.boundingBox())!.width).toBeGreaterThan(table.width - 60);

  await studies.getByRole("button", { name: `Collapse ${TITLES.p1}` }).click();
  await expect(band).toHaveCount(0);
});

test("Leave out writes an exclusion as a new revision, and Put back removes it", async ({ page }) => {
  const { fake, studies } = await open(page);

  await studies.getByRole("button", { name: `Leave out ${TITLES.p5}` }).click();
  await expect(studies.getByRole("button", { name: `Put back ${TITLES.p5}` })).toBeVisible();
  expect(fake.state().specs.filter((s) => s.id === SPEC).at(-1)?.comparability?.exclusions.map((e) => e.paperId)).toEqual(["p3", "p5"]);

  await studies.getByRole("button", { name: `Put back ${TITLES.p5}` }).click();
  await expect(studies.getByRole("button", { name: `Leave out ${TITLES.p5}` })).toBeVisible();
  expect(fake.state().specs.filter((s) => s.id === SPEC).at(-1)?.comparability?.exclusions.map((e) => e.paperId)).toEqual(["p3"]);
});

test("confirming folds the list to one line of names that reopens it", async ({ page }) => {
  const { studies } = await open(page);

  await expect(studies.getByText("You agree these rows stand for each study. 4 agent choices inside.")).toBeVisible();
  await studies.getByRole("button", { name: "Confirm 3 studies as inputs" }).click();

  await expect(studies.getByText("confirmed · rev 1")).toBeVisible();
  await expect(studies.getByRole("grid", { name: "Studies" })).toHaveCount(0);
  await expect(studies.getByText(`${TITLES.p1}, ${TITLES.p2}, ${TITLES.p5}`)).toBeVisible();

  await studies.getByRole("button", { name: "Show studies" }).click();
  await expect(studies.getByRole("grid", { name: "Studies" })).toBeVisible();
  await expect(studies.getByText("confirmed · rev 1")).toBeVisible();
});

test("confirming a revision another write has passed rereads and says so", async ({ page }) => {
  const { fake, studies } = await open(page);

  const latest = fake.state().specs.at(-1)!;
  fake.handle("POST", `${api}/topic/t1/analysis-spec/${SPEC}`, { ...latest, expectedRevision: 1 });
  await studies.getByRole("button", { name: "Confirm 3 studies as inputs" }).click();

  await expect(studies.getByText("This exploration has a newer revision, shown now.", { exact: false })).toBeVisible();
  await expect(studies.getByText("Not confirmed", { exact: true })).toBeVisible();
  await expect(studies.getByRole("button", { name: "Confirm 3 studies as inputs" })).toBeEnabled();
});

test.describe("a revision the server serves uncounted", () => {
  test("counts the studies its filters keep, and confirms them for a run", async ({ page }) => {
    const { studies } = await open(page, { uncounted: true });
    await expect(studies.getByText(/match these filters/)).toBeVisible();
    await studies.getByRole("button", { name: /^Confirm \d+ stud(y|ies) as inputs$/ }).click();
    await expect(studies.getByText("confirmed · rev 1")).toBeVisible();
    await expect(page.getByRole("button", { name: "Run" })).toBeVisible();
  });

  test("says so when its filters keep no study, and offers no confirmation", async ({ page }) => {
    const fixture = studiesFixture();
    fixture.specs = fixture.specs.map((spec) => ({
      ...spec,
      selection: spec.selection && {
        ...spec.selection,
        outcome: spec.selection.outcome && { ...spec.selection.outcome, field: RESULT_FIELDS.measureType, values: ["nothing"] },
      },
    }));
    const { studies } = await open(page, { fixture, uncounted: true });
    await expect(studies.getByText("No study matches these filters. Change them under Your data to keep some.")).toBeVisible();
    await expect(studies.getByRole("button", { name: /^Confirm/ })).toHaveCount(0);
  });
});
