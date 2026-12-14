import { apiPrefix as api } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { expect, test } from "./app";

// The working set and the review seed are the demo's, which this spec leaves unserved.
test.use({ signedIn: true, tolerated: [`${api}/topic/t1/runs/r1/working-set`, "/metacensus/demo/review-seed/r1.json"] });

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

const run = { id: "r1", recorded: "2026-12-01T00:00:00Z", topicId: "t1", name: "run-1", papers: [], frames: [] };
const summary = { id: "res1", paperId: "p1", schemaVersion: "s1", rows: 2 };
const result = {
  id: "res1",
  topicId: "t1",
  runId: "r1",
  paperId: "p1",
  schemaVersion: "s1",
  evidence: [{ key: "e1", kind: "Quote", ref: "", at: "Results", text: "Twelve of forty had the outcome." }],
  rows: [
    { entity: "group", key: "g1", parentKey: "", cells: [{ field: "outcome_id", values: [{ kind: "Text", text: "outcome-a" }], evidenceKeys: ["e1"] }] },
    { entity: "finding", key: "f1", parentKey: "g1", cells: [{ field: "n_events", values: [{ kind: "Number", number: "12" }], evidenceKeys: ["e1"] }] },
  ],
};

const stubRun = async (page: Page) => {
  await page.route(`**${api}/topic/t1/run`, (route) => route.fulfill(json({ items: [run] })));
  await page.route(new RegExp(`${api}/topic/t1/run/r1/result(\\?.*)?$`), (route) => route.fulfill(json({ items: [summary] })));
  await page.route(`**${api}/topic/t1/run/r1/result/res1`, (route) => route.fulfill(json(result)));
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill(json({ items: [{ id: "p1", content: { topicId: "t1", publicationId: "pub1" }, publication: { title: "A synthetic paper" } }] })),
  );
};

test("Data's table lists the run's papers from the API and opens a paper's findings", async ({ page }) => {
  await stubRun(page);
  await page.goto("/topics/t1/topic-review/data?mode=table");
  await expect(page.getByText("No extraction yet")).toHaveCount(0);
  await page.getByText("A synthetic paper").first().click();
  await page.getByText("outcome-a").click();
  await expect(page.getByText("Twelve of forty had the outcome.").first()).toBeVisible();
});
