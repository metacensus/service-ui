import { apiPrefix as api, type PaperSigned, type Publication } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, test } from "./app";

// No API serves the explore or working-set routes: each answers 501 or 404 here on purpose.
test.use({
  signedIn: true,
  tolerated: [
    `${api}/explore/query`,
    `${api}/topic/t1/runs/r1/working-set`,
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
  await page.route(`**${api}/topic/t1/run/r1/result/res1`, (route) =>
    route.fulfill(json({ id: "res1", topicId: "t1", runId: "r1", paperId: "p1", schemaVersion: "s1", evidence: [], rows: [] })),
  );
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill(json({ items: [{ ...paper, publication }] })));
  await page.route(`**${api}/topic/t1/runs/r1/working-set**`, (route) => route.fulfill(json({ error: "not implemented", code: "unimplemented" }, 501)));
  await page.route(`**${api}/explore/query`, (route) => route.fulfill(json({ error: "not implemented", code: "unimplemented" }, 501)));
}

test("Data's chat says the data agent is not connected, and takes no more questions", async ({ page }) => {
  await serveRunWithoutAgent(page);
  await page.goto("/topics/t1/topic-review/data?mode=chat");
  const question = page.getByLabel("Ask the reviewed evidence");
  await question.fill("Which papers report sample sizes?");
  await page.getByRole("button", { name: "Search the evidence" }).click();

  await expect(page.getByText("The data agent is not connected yet, so it can't answer here.")).toBeVisible();
  await expect(page.getByText("Which papers report sample sizes?")).toBeVisible();
  await expect(question).toBeVisible();
  await expect(question).toBeDisabled();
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

test("a 503 from the data agent says it is not connected and leaves the box usable", async ({ page }) => {
  await serveRunWithoutAgent(page);
  await page.route(`**${api}/explore/query`, (route) => route.fulfill(json({ error: "no agent", code: "unavailable" }, 503)));
  await page.goto("/topics/t1/topic-review/data?mode=chat");
  const question = page.getByLabel("Ask the reviewed evidence");
  await question.fill("Which papers report sample sizes?");
  await page.getByRole("button", { name: "Search the evidence" }).click();

  await expect(page.getByText("The data agent is not connected yet, so it can't answer here.")).toBeVisible();
  await expect(question).toBeVisible();
  await expect(question).toBeEnabled();
});

test("a 429 with no code shows the body's message", async ({ page }) => {
  await serveRunWithoutAgent(page);
  await page.route(`**${api}/explore/query`, (route) => route.fulfill(json({ message: "Slow down" }, 429)));
  await page.goto("/topics/t1/topic-review/data?mode=chat");
  await page.getByLabel("Ask the reviewed evidence").fill("Which papers report sample sizes?");
  await page.getByRole("button", { name: "Search the evidence" }).click();

  await expect(page.getByText("Slow down")).toBeVisible();
});

test("a 500 from the data agent shows the error box, not the not-connected line", async ({ page }) => {
  await serveRunWithoutAgent(page);
  await page.route(`**${api}/explore/query`, (route) => route.fulfill(json({ error: "the agent fell over", code: "internal" }, 500)));
  await page.goto("/topics/t1/topic-review/data?mode=chat");
  await page.getByLabel("Ask the reviewed evidence").fill("Which papers report sample sizes?");
  await page.getByRole("button", { name: "Search the evidence" }).click();

  await expect(page.getByText("the agent fell over")).toBeVisible();
  await expect(page.getByText("The data agent is not connected yet")).toHaveCount(0);
});

test("a new chat after an unanswered question clears it and enables the box", async ({ page }) => {
  await serveRunWithoutAgent(page);
  await page.goto("/topics/t1/topic-review/data?mode=chat");
  const question = page.getByLabel("Ask the reviewed evidence");
  await question.fill("Which papers report sample sizes?");
  await page.getByRole("button", { name: "Search the evidence" }).click();
  await expect(question).toBeVisible();
  await expect(question).toBeDisabled();
  await page.getByRole("button", { name: "Clear chat" }).click();
  await expect(question).toBeEnabled();
  await expect(page.getByText("The data agent is not connected yet")).toHaveCount(0);
});

test("a restored chat turn with evidence shows no selection bubble when the working set is not served", async ({ page }) => {
  await serveRunWithoutAgent(page);
  const evidence = {
    evidence_id: "ev1",
    paper_id: "p1",
    row_index: 0,
    field: "n_total",
    source_index: 1,
    title: "Synthetic sleep study",
    pdf_path: "",
    pdf_available: false,
    value: 120,
    quote: "We enrolled 120 adults.",
    location: "Methods",
    article_page: 1,
    pdf_page: null,
    resolution: "unresolved",
    highlight: null,
    cell: null,
    review_status: "unreviewed",
  };
  const stored = {
    version: 1,
    sessionId: "4f1c6a3e-0000-4000-8000-000000000001",
    turns: [{ question: "How many adults?", response: { answer: "120 adults.", model: "fixture", steps: [], evidence: [evidence] } }],
    active: evidence,
  };
  await page.addInitScript((value) => sessionStorage.setItem("metacensus:explore-chat:v1:t1:r1", value), JSON.stringify(stored));
  await page.goto("/topics/t1/topic-review/data?mode=chat");
  await expect(page.getByText("How many adults?")).toBeVisible();
  await expect(page.getByText("Source lens")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/Selection unavailable|Checking/);
});
