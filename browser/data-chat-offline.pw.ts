import { apiPrefix as api, type PaperSigned, type Publication } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, test } from "./app";

// No API serves the explore or working-set routes, and the demo's review seed is absent: each answers 404 here on purpose.
test.use({
  signedIn: true,
  tolerated: [
    `${api}/explore/query`,
    `${api}/topic/t1/runs/r1/working-set`,
    "/metacensus/demo/review-seed/r1.json",
  ],
});

const publication: Publication = {
  id: "pub1",
  recorded: "2026-01-01T00:00:00Z",
  identifiers: [],
  title: "Synthetic sleep study",
  journal: "Journal of Examples",
  published: "2021",
  abstract: "",
  authors: [],
};
const paper: PaperSigned = {
  id: "p1",
  recorded: "2026-01-01T00:00:00Z",
  content: { topicId: "t1", publicationId: "pub1" },
};

const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

async function serveRunWithoutAgent(page: Page) {
  await page.route(`**${api}/topic/t1/run`, (route) =>
    route.fulfill(json({ items: [{ id: "r1", recorded: "2026-12-01T00:00:00Z", topicId: "t1", name: "run-1", papers: [], frames: [] }] })),
  );
  await page.route(`**${api}/topic/t1/run/r1/result*`, (route) =>
    route.fulfill(json({ items: [{ id: "res1", paperId: "p1", schemaVersion: "s1", rows: 0 }] })),
  );
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill(json({ items: [{ ...paper, publication }] })));
  await page.route(`**${api}/topic/t1/runs/r1/working-set**`, (route) => route.fulfill(json({ error: "not found" }, 404)));
  await page.route(`**${api}/explore/query`, (route) => route.fulfill(json({ error: "not found" }, 404)));
}

test("Data's chat says the data agent is not connected, and takes no more questions", async ({ page }) => {
  await serveRunWithoutAgent(page);
  await page.goto("/topics/t1/topic-review/data?mode=chat");
  const question = page.getByLabel("Ask the reviewed evidence");
  await question.fill("Which papers report sample sizes?");
  await page.getByRole("button", { name: "Search the evidence" }).click();

  await expect(page.getByText("The data agent is not connected yet, so it can't answer here.")).toBeVisible();
  await expect(page.getByText("Which papers report sample sizes?")).toBeVisible();
  await expect(question).toBeHidden();
  await expect(page.locator("body")).not.toContainText(/Request failed|Working set|Selection unavailable/);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("Data's table lists the papers with no working-set controls when the working set is not served", async ({ page }) => {
  await serveRunWithoutAgent(page);
  await page.goto("/topics/t1/topic-review/data?mode=table");
  await expect(page.getByText("Synthetic sleep study")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Working set|Clear working set|Request failed/);
  expect((await axe(page).analyze()).violations).toEqual([]);
});
