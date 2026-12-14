import { apiPrefix as api, type PaperSigned, type Publication } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, test } from "./app";

// No API serves the working set, and the demo's review seed is absent: each answers 501 or 404 here on purpose.
test.use({
  signedIn: true,
  tolerated: [`${api}/topic/t1/runs/r1/working-set`, "/metacensus/demo/review-seed/r1.json"],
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

async function serveRunWithoutWorkingSet(page: Page) {
  await page.route(`**${api}/topic/t1/run`, (route) =>
    route.fulfill(json({ items: [{ id: "r1", recorded: "2026-12-01T00:00:00Z", topicId: "t1", name: "run-1", papers: [], frames: [] }] })),
  );
  await page.route(`**${api}/topic/t1/run/r1/result*`, (route) =>
    route.fulfill(json({ items: [{ id: "res1", paperId: "p1", schemaVersion: "s1", rows: 0 }] })),
  );
  await page.route(`**${api}/topic/t1/run/r1/result/res1`, (route) =>
    route.fulfill(
      json({
        id: "res1",
        paperId: "p1",
        evidence: [{ key: "a1", kind: "Quote", ref: "", at: "Methods", text: "We enrolled 120 adults." }],
        rows: [
          {
            entity: "Study",
            key: "s1",
            parentKey: "",
            cells: [{ field: "Sample size", values: [{ kind: "Number", number: "120" }], evidenceKeys: ["a1"] }],
          },
        ],
      }),
    ),
  );
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill(json({ items: [{ ...paper, publication }] })));
  // The run names no file, and the publication holds none.
  await page.route(`**${api}/publication/pub1/file`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/run/r1/review-set*`, (route) =>
    route.fulfill(
      json({
        items: [
          {
            id: "rs1",
            paperId: "p1",
            reviewItems: [
              { key: "k1", kind: "value", selected: true, mandatory: true, seconds: 0, summary: "Sample size is 120", evidenceKeys: ["a1"], covers: [] },
            ],
          },
        ],
      }),
    ),
  );
  await page.route(`**${api}/topic/t1/runs/r1/working-set**`, (route) => route.fulfill(json({ error: "not implemented", code: "unimplemented" }, 501)));
}

test("Review lists the run's tasks over every paper when the working set is not served", async ({ page }) => {
  await serveRunWithoutWorkingSet(page);
  await page.goto("/topics/t1/topic-review");
  await page.getByLabel("Include non-ambiguous extractions").check();
  await expect(page.getByText("Showing 1/1")).toBeVisible();
  await expect(page.getByText("0/1 tasks decided")).toBeVisible();
  await expect(page.getByLabel("Use working set")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/working set could not be loaded/i);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a review task opens when the working set is not served", async ({ page }) => {
  await serveRunWithoutWorkingSet(page);
  await page.goto(`/topics/t1/topic-review/units/${encodeURIComponent("p1 k1")}`);
  await expect(page.getByText("Sample size is 120").first()).toBeVisible();
  await expect(page.getByTestId("task-page-message")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/working set could not be loaded/i);
});

test("a 500 from the working set shows the could-not-be-loaded box", async ({ page }) => {
  await serveRunWithoutWorkingSet(page);
  await page.route(`**${api}/topic/t1/runs/r1/working-set**`, (route) => route.fulfill(json({ error: "boom", code: "internal" }, 500)));
  await page.goto("/topics/t1/topic-review");
  await expect(page.getByText(/working set could not be loaded/i)).toBeVisible();
});
