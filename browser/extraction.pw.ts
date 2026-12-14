import {
  apiPrefix as api,
  Identifier_Scheme,
  type PaperSigned,
  type Publication,
} from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, test } from "./app";

test.use({
  signedIn: true,
  tolerated: [`${api}/topic/t1/paper/missing`, `${api}/topic/t1/run`],
});

const paper: PaperSigned = {
  id: "p1",
  recorded: "2026-01-01T00:00:00Z",
  content: { topicId: "t1", publicationId: "pub1" },
};
const publication: Publication = {
  id: "pub1",
  recorded: "2026-01-01T00:00:00Z",
  identifiers: [
    { scheme: Identifier_Scheme.Doi, value: "10.1000/xyz" },
    { scheme: Identifier_Scheme.Pmid, value: "12345" },
  ],
  title: "Sleep and memory",
  journal: "Journal of Sleep",
  published: "2021 Mar 4",
  abstract: "Sleep helps memory.",
  authors: [],
};

const json = (body: unknown, status = 200) => ({
  status,
  contentType: "application/json",
  body: JSON.stringify(body),
});

const stubPaper = async (page: Page) => {
  await page.route(`**${api}/topic/t1/paper/p1`, (route) =>
    route.fulfill(json(paper)),
  );
  await page.route(`**${api}/publication/pub1`, (route) =>
    route.fulfill(json(publication)),
  );
};

test("the extraction page shows the publication's title and says run results are not available yet", async ({
  page,
}) => {
  await stubPaper(page);
  await page.route(`**${api}/topic/t1/run`, (route) =>
    route.fulfill(json({ error: "not implemented", code: "unimplemented" }, 501)),
  );
  await page.goto("/topics/t1/topic-extraction/p1");
  await expect(
    page.getByRole("heading", { name: "Sleep and memory" }),
  ).toBeVisible();
  await expect(page.getByText("Run results are not available yet.")).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a missing paper says so", async ({ page }) => {
  await page.route(`**${api}/topic/t1/paper/missing`, (route) =>
    route.fulfill({
      status: 404,
      contentType: "text/plain",
      body: "not found",
    }),
  );
  await page.goto("/topics/t1/topic-extraction/missing");
  await expect(page.getByText("This topic has no such paper.")).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("the extraction page shows a run's rows and its review set", async ({ page }) => {
  await stubPaper(page);
  await page.route(`**${api}/topic/t1/run`, (route) =>
    route.fulfill(
      json({
        items: [
          { id: "r1", recorded: "2026-12-01T00:00:00Z", topicId: "t1", name: "run-1", papers: [] },
        ],
      }),
    ),
  );
  await page.route(`**${api}/topic/t1/run/r1/result?*`, (route) =>
    route.fulfill(
      json({ items: [{ id: "res1", paperId: "p1", schemaVersion: "s1", rows: 1 }] }),
    ),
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
  await page.route(`**${api}/topic/t1/run/r1/review-set`, (route) =>
    route.fulfill(
      json({
        items: [
          {
            id: "rs1",
            paperId: "p1",
            reviewItems: [
              { key: "k1", kind: "value", selected: true, mandatory: true, seconds: 0, summary: "Sample size is 120", evidenceKeys: [], covers: [] },
            ],
          },
        ],
      }),
    ),
  );
  await page.goto("/topics/t1/topic-extraction/p1");
  await expect(page.getByRole("heading", { name: "Study" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review set", exact: true })).toBeVisible();
  await expect(page.getByText("Sample size is 120")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Run-wide review set" })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("Extraction's section nav links to the latest run's results", async ({ page }) => {
  await page.route(`**${api}/topic/t1/run`, (route) =>
    route.fulfill(
      json({
        items: [{ id: "r1", recorded: "2026-12-01T00:00:00Z", topicId: "t1", name: "run-1", papers: [] }],
      }),
    ),
  );
  await page.route(`**${api}/topic/t1/run/r1/result?*`, (route) =>
    route.fulfill(json({ items: [{ id: "res1", paperId: "p1", schemaVersion: "s1", rows: 1 }] })),
  );
  await page.goto("/topics/t1/topic-review/schema");
  await expect(page.getByRole("link", { name: "Results" })).toHaveAttribute(
    "href",
    "/topics/t1/topic-extraction/p1",
  );
});

test("Extraction's section nav has no Results tab for a topic without runs", async ({ page }) => {
  await page.route(`**${api}/topic/t1/run`, (route) => route.fulfill(json({ items: [] })));
  await page.goto("/topics/t1/topic-review/schema");
  await expect(page.getByRole("link", { name: "Schema" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Results" })).toHaveCount(0);
});
