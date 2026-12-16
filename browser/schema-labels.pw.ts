import { apiPrefix as api } from "@metacensus/library-api";
import { axe, expect, test } from "./app";

test.use({ signedIn: true });

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const field = (name: string, vocabulary = "") => ({ name, type: "string", description: "", mode: "stated", required: false, vocabulary });
const entry = (id: string, label: string) => ({ id, label, status: "Active", scope: "", excludes: "", aliases: [], broader: "", components: [], attributes: [] });
const vocabulary = (name: string, entries: ReturnType<typeof entry>[]) => ({
  id: name, topicId: "t1", runId: "r1", name, version: "v001", sha256: "", closed: true, authority: "", entries, retired: [],
});

const run = {
  id: "r1", recorded: "2026-12-01T00:00:00Z", topicId: "t1", name: "run-1", userId: "u1", roles: [], papers: [], pins: [],
  frames: [{ version: "v1", sha256: "", entities: [
    { name: "batch", parent: "", key: ["batch_id"], fields: [field("batch_id"), field("material_id", "batch.material"), field("grade_id", "batch.grade"), field("source_id", "batch.source")] },
  ] }],
};

test("a group's labels sit under a heading per vocabulary, one with no entries saying so", async ({ page }) => {
  await page.route(`**${api}/topic/t1/run`, (route) => route.fulfill(json({ items: [run] })));
  await page.route(new RegExp(`${api}/topic/t1/run/r1/result(\\?.*)?$`), (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) =>
    route.fulfill(
      json({
        items: [
          vocabulary("batch.material", [entry("clay", "Clay"), entry("glass", "Glass")]),
          vocabulary("batch.grade", [entry("low", "Low")]),
          vocabulary("batch.source", []),
        ],
      }),
    ),
  );
  await page.goto("/topics/t1/topic-review/schema");
  await page.locator('button[data-group="batch"]').click();

  const diagram = page.getByTestId("schema-diagram");
  await expect(diagram.getByRole("heading", { level: 3 })).toHaveText([
    "batch.material · 2 entries",
    "batch.grade · 1 entry",
    "batch.source · no entries",
  ]);
  await expect(page.locator("button[data-label]")).toHaveCount(3);
  await expect(diagram.getByRole("heading", { level: 2, name: "Schema fields" })).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);
});
