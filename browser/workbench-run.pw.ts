import { apiPrefix as api, type PaperSigned, type Publication } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { createFake } from "../src/features/workbench/fake/fake";
import { serveFake } from "../src/features/workbench/fake/serve";
import { SPEC, TITLES, studiesFixture } from "../src/features/workbench/studies/fixtures";
import { axe, expect, test } from "./app";

test.use({ signedIn: true, viewport: { width: 1440, height: 900 } });

const paper = (id: string, title: string): PaperSigned => ({
  id,
  recorded: "2026-01-02T00:00:00Z",
  content: { topicId: "t1", publicationId: `pub-${id}` },
  publication: { id: `pub-${id}`, recorded: "2026-01-01T00:00:00Z", identifiers: [], title, journal: "", published: "2021", abstract: "", authors: [] } satisfies Publication,
});

/** Opens the fixture's exploration in Python and confirms its studies. */
async function confirmed(page: Page, fixture = studiesFixture()) {
  const fake = createFake({ fixture });
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: Object.entries(TITLES).map(([id, title]) => paper(id, title)) }) }),
  );
  await serveFake(page, fake);
  await page.goto(`/topics/t1/topic-workbench/${SPEC}?sandbox=python`);
  const canvas = page.getByRole("region", { name: "Canvas" });
  await canvas.getByRole("button", { name: "Confirm 3 studies as inputs" }).click();
  return { fake, canvas };
}

/** Confirms the studies and runs them. */
async function run(page: Page) {
  const { fake, canvas } = await confirmed(page);
  // Where the studies sit in the canvas's content, whatever it is scrolled to.
  const studiesAt = () =>
    canvas.getByRole("heading", { name: "Studies", level: 2 }).evaluate((heading) => {
      const scroller = heading.closest("section[aria-label='Canvas']")!;
      return heading.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
    });
  const before = await studiesAt();
  await canvas.getByRole("button", { name: "Run", exact: true }).click();
  const shelf = canvas.getByRole("tablist", { name: "Results" });
  await expect(shelf.getByRole("tab", { name: /Result 1/ })).toContainText("Running");
  await expect(shelf.getByRole("progressbar", { name: "Result 1 progress" })).toBeVisible();
  expect(await studiesAt()).toBe(before);
  const chat = page.getByRole("complementary", { name: "Stats agent" });
  return { fake, canvas, shelf, chat };
}

test("Run starts the confirmed revision, its tab runs on the shelf, and the result arrives finished", async ({ page }) => {
  const { fake, canvas, shelf, chat } = await run(page);
  expect(fake.state().analyses.map((a) => [a.analysisSpecId, a.specRevision, a.sandbox])).toEqual([[SPEC, 1, "StatsPython"]]);
  // The run shows in the chat while it runs, open with its progress, and the composer stays live.
  const block = chat.getByRole("listitem", { name: "Run" });
  await expect(block).toContainText("Running · rev 1 · Python");
  await expect(block.getByRole("progressbar", { name: "Run progress" })).toBeVisible();
  await expect(chat.getByRole("textbox", { name: "Message the agent" })).toBeEnabled();

  fake.finish("Complete");
  await expect(block).toContainText("Run complete · rev 1 · Python");
  await expect(block.getByRole("button", { name: "Show run" })).toBeVisible();
  await expect(shelf.getByRole("tab", { name: /Result 1/ })).toContainText("OR 1.80 (1.30–2.40)");
  await expect(shelf.getByRole("progressbar")).toHaveCount(0);
  const result = canvas.getByRole("region", { name: "Result", exact: true });
  await expect(result.getByRole("group", { name: "Odds ratio 1.80, 95% CI 1.30 to 2.40" })).toBeVisible();
  await expect(result.getByText("Result 1 · random_effects · k = 3 · rev 1 · u1")).toBeVisible();
  await expect(result.getByText("Fewer than five studies were pooled.")).toBeVisible();
  await expect(result.getByRole("group", { name: "Forest plot" })).toBeVisible();
  await expect(result.getByRole("img", { name: `${TITLES.p1}: 1.80 (95% CI 1.10 to 2.90)` })).toBeVisible();
  await expect(result.getByRole("tab")).toHaveText(["Forest", "Heterogeneity", "Leave one out", "Data"]);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await result.getByRole("tab", { name: "Leave one out" }).click();
  await expect(result.getByRole("grid", { name: "Leave one out" })).toBeVisible();

  await expect(canvas.getByRole("heading", { name: "Your data" })).toHaveCount(0);
  await canvas.getByRole("group", { name: "Plan" }).getByRole("button", { name: "Show plan" }).click();
  await expect(canvas.getByRole("heading", { name: "Your data" })).toBeVisible();
  await expect(canvas.getByRole("heading", { name: "Agent's model" })).toBeVisible();
});

test("Run stays unavailable, and says why, while the plan has no steps", async ({ page }) => {
  const fixture = studiesFixture();
  const { canvas } = await confirmed(page, { ...fixture, specs: fixture.specs.map((spec) => ({ ...spec, plan: [] })) });
  await expect(canvas.getByRole("button", { name: "Run", exact: true })).toBeDisabled();
  await expect(canvas.getByText("The plan has no steps yet.")).toBeVisible();
});

test("a failed run says its error on the canvas, and its tab says it failed", async ({ page }) => {
  const { fake, canvas, shelf, chat } = await run(page);

  fake.finish("Failed");
  await expect(chat.getByRole("listitem", { name: "Run" })).toContainText("Run failed · rev 1 · Python: The fit did not converge.");
  await expect(shelf.getByRole("tab", { name: /Result 1/ })).toContainText("Failed");
  await expect(canvas.getByRole("region", { name: "Result", exact: true }).getByText("Result 1 failed: The fit did not converge.")).toBeVisible();
  await expect(canvas.getByRole("heading", { name: "Your data" })).toBeVisible();
});

test("studies that do not pool are a result: why, and what would unblock them, with no plot or tabs", async ({ page }) => {
  const { fake, canvas } = await run(page);

  fake.finish("NotPoolable");
  const result = canvas.getByRole("region", { name: "Result", exact: true });
  await expect(result.getByText("Not poolable", { exact: true })).toBeVisible();
  await expect(result.getByText("Fewer than two studies remain.")).toBeVisible();
  await expect(result.getByText("To pool them: Include a second study.")).toBeVisible();
  await expect(result.getByRole("group", { name: "Forest plot" })).toHaveCount(0);
  await expect(result.getByRole("tab")).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});
