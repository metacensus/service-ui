import { apiPrefix as api } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { expect, test } from "./app";

// The working set is the demo's, which this spec leaves unserved.
test.use({ signedIn: true, tolerated: [`${api}/topic/t1/runs/r1/working-set`] });

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const entry = (id: string, label: string) => ({ id, label, status: "Active", scope: "", excludes: "", aliases: [], broader: "", components: [], attributes: [] });
const term = (id: string) => ({ kind: "Term", term: { vocabulary: "dose.route", id, printed: "" } });
const cell = (field: string, ...values: unknown[]) => ({ field, values, evidenceKeys: [] });

const run = {
  id: "r1", recorded: "2026-12-01T00:00:00Z", topicId: "t1", name: "run-1", userId: "u1", roles: [], pins: [],
  papers: [],
  frames: [{ version: "v1", sha256: "", entities: [
    { name: "dose", parent: "", key: ["dose_id"], fields: [{ name: "dose_id", type: "string", description: "", mode: "stated", required: false, vocabulary: "" }, { name: "route_id", type: "string", description: "", mode: "stated", required: false, vocabulary: "dose.route" }] },
  ] }],
};
const vocabulary = {
  id: "dose.route", topicId: "t1", runId: "r1", name: "dose.route", version: "v001", sha256: "", closed: true, authority: "",
  entries: [entry("oral", "Oral"), entry("iv", "Intravenous")], retired: [],
};
const resultOf = (id: string, paperId: string, routes: string[]) => ({
  id, topicId: "t1", runId: "r1", paperId, schemaVersion: "v1", evidence: [],
  rows: routes.map((route, i) => ({ entity: "dose", key: `d${i}`, parentKey: "", cells: [cell("dose_id", { kind: "Text", text: `dose-${i}` }), cell("route_id", term(route))] })),
});
const results = [resultOf("res1", "p1", ["oral", "oral"]), resultOf("res2", "p2", ["iv"])];

const serve = async (page: Page) => {
  await page.route(`**${api}/topic/t1/run`, (route) => route.fulfill(json({ items: [run] })));
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) => route.fulfill(json({ items: [vocabulary] })));
  await page.route(new RegExp(`${api}/topic/t1/run/r1/result(\\?.*)?$`), (route) =>
    route.fulfill(json({ items: results.map((r) => ({ id: r.id, paperId: r.paperId, schemaVersion: "v1", rows: r.rows.length })) })),
  );
  for (const result of results) await page.route(`**${api}/topic/t1/run/r1/result/${result.id}`, (route) => route.fulfill(json(result)));
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill(json({ items: ["p1", "p2"].map((id) => ({ id, content: { topicId: "t1", publicationId: `pub-${id}` }, publication: { title: `Paper ${id}` } })) })),
  );
};

test("choosing a category lists the papers whose findings hold it, and the chip counts them", async ({ page }) => {
  await serve(page);
  await page.goto("/topics/t1/topic-review/data?mode=table");
  const oral = page.getByRole("button", { name: /^Oral/ });
  await expect(oral).toContainText("1");
  await expect(page.getByRole("button", { name: /^Intravenous/ })).toContainText("1");
  await oral.click();
  await expect(page.getByRole("heading", { name: "1 paper" })).toBeVisible();
  await expect(page.getByText("Paper p1").first()).toBeVisible();
  await expect(page.getByText("Paper p2")).toHaveCount(0);
});

test.describe("when one paper's result is not served", () => {
  test.use({ tolerated: [`${api}/topic/t1/runs/r1/working-set`, `${api}/topic/t1/run/r1/result/res2`] });

  test("the table lists both papers, the other stays filterable, and the note counts what is covered", async ({ page }) => {
    await serve(page);
    await page.route(`**${api}/topic/t1/run/r1/result/res2`, (route) => route.fulfill({ status: 500, body: "boom" }));
    await page.goto("/topics/t1/topic-review/data?mode=table");
    await expect(page.getByText("Category counts cover 1 of 2 papers.")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("button", { name: /^Oral/ })).toContainText("1");
    await page.getByRole("button", { name: /^Oral/ }).click();
    await expect(page.getByRole("heading", { name: "1 paper" })).toBeVisible();
    await expect(page.getByText("Paper p1").first()).toBeVisible();
  });
});
