import { apiPrefix as api } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, test } from "./app";

test.use({ signedIn: true });

const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });

const field = (name: string, vocabulary = "") => ({ name, type: "string", description: "", mode: "stated", required: false, vocabulary });
const run = {
  id: "r1",
  recorded: "2026-12-01T00:00:00Z",
  topicId: "t1",
  name: "run-1",
  userId: "u1",
  roles: [],
  papers: [],
  pins: [],
  frames: [
    {
      version: "v1",
      sha256: "",
      entities: [
        { name: "batch", parent: "", key: ["batch_id"], fields: [field("batch_id"), field("material_id", "batch.material"), field("note")] },
        { name: "trial", parent: "batch", key: ["trial_id"], fields: [field("trial_id"), field("phase")] },
      ],
    },
  ],
};

const entry = (id: string, label: string) => ({ id, label, status: "Active", scope: "", excludes: "", aliases: [], broader: "", components: [], attributes: [] });
const material = {
  id: "voc1",
  topicId: "t1",
  runId: "r1",
  name: "batch.material",
  version: "v001",
  sha256: "",
  closed: false,
  authority: "",
  entries: [entry("clay", "Clay"), entry("glass", "Glass"), entry("sand", "Sand")],
  retired: [{ oldId: "mud", reason: "duplicate", version: "v001", replacedBy: "clay", consider: [], targetField: "", migrationRule: "" }],
};

const value = { text: "", number: "", flag: false, missing: "" };
const term = (id: string, printed: string) => ({ ...value, kind: "Term", term: { vocabulary: "batch.material", id, printed } });
const missing = { ...value, kind: "Missing", missing: "not_stated" };
const material_id = (...values: unknown[]) => [{ field: "material_id", values, evidenceKeys: [] }];

// Clay is printed "clay" twice, "Clay" once, "mud" (a retired id) once, and once with no printed label.
const cellsOf: Record<string, unknown[][]> = {
  p1: [[term("clay", "clay")], [term("clay", "Clay")]],
  p2: [[term("clay", "clay")], [term("mud", "mud")], [term("glass", "")]],
  p3: [[term("clay", "")], [missing], [term("", "slurry")]],
};

const stubRun = async (page: Page, vocabularies: (() => ReturnType<typeof json>) | null = null) => {
  await page.route(`**${api}/topic/t1/run`, (route) => route.fulfill(json({ items: [run] })));
  await page.route(new RegExp(`${api}/topic/t1/run/r1/result(\\?.*)?$`), (route) =>
    route.fulfill(json({ items: Object.keys(cellsOf).map((paperId) => ({ id: `res-${paperId}`, paperId, schemaVersion: "v1", rows: 1 })) })),
  );
  await page.route(`**${api}/topic/t1/run/r1/result/*`, (route) => {
    const paperId = new URL(route.request().url()).pathname.split("res-").pop()!;
    return route.fulfill(
      json({
        id: `res-${paperId}`,
        topicId: "t1",
        runId: "r1",
        paperId,
        schemaVersion: "v1",
        evidence: [],
        rows: cellsOf[paperId].map((values, i) => ({ entity: "batch", key: `${paperId}-${i}`, parentKey: "", cells: material_id(...values) })),
      }),
    );
  });
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) =>
    route.fulfill(vocabularies ? vocabularies() : json({ items: [material] })),
  );
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill(
      json({
        items: Object.keys(cellsOf).map((id) => ({ id, content: { topicId: "t1", publicationId: `pub-${id}` }, publication: { title: `Synthetic study ${id}` } })),
      }),
    ),
  );
};

test("a label lists the forms its cells were printed as, most cells first", async ({ page }) => {
  await stubRun(page);
  await page.goto("/topics/t1/topic-review/schema");
  await page.locator('button[data-group="batch"]').click();
  await expect(page.getByText("Counting values")).toHaveCount(0);
  await page.locator('button[data-label="batch.material:clay"]').click();

  const forms = page.getByTestId("reported-forms");
  await expect(forms.getByRole("heading", { name: "Reported forms" })).toBeVisible();
  await expect(forms.getByRole("listitem")).toHaveText([
    "clay2 papers2 cells",
    "ClaySynthetic study p11 cell",
    "mudSynthetic study p21 cell",
    "printed form not recordedSynthetic study p31 cell",
  ]);
  expect((await axe(page).analyze()).violations).toEqual([]);

  // A label no cell names says so.
  await page.locator('button[data-label="batch.material:sand"]').click();
  await expect(forms.getByText("No cell of the results read carries this label.")).toBeVisible();
});

test("a form's papers open on hover or focus and stay open once clicked", async ({ page }) => {
  await stubRun(page);
  await page.goto("/topics/t1/topic-review/schema");
  await page.locator('button[data-group="batch"]').click();
  await page.locator('button[data-label="batch.material:clay"]').click();

  const trigger = page.locator('button[data-papers="clay"]');
  const popover = page.getByRole("dialog", { name: "Reported in 2 papers" });
  await expect(trigger).toHaveText("2 papers");
  await expect(popover).toBeHidden();

  await trigger.hover();
  await expect(popover.getByText("Reported in 2 papers")).toBeVisible();
  await expect(popover.getByRole("listitem")).toHaveText(["Synthetic study p1", "Synthetic study p2"]);
  await page.mouse.move(5, 5);
  await expect(popover).toBeHidden();

  await trigger.focus();
  await expect(popover).toBeVisible();
  await trigger.blur();
  await expect(popover).toBeHidden();

  await trigger.click();
  await page.mouse.move(5, 5);
  await page.waitForTimeout(400);
  await expect(popover).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  // Escape closes the popover and leaves the label selected.
  await page.keyboard.press("Escape");
  await expect(popover).toBeHidden();
  await expect(page.getByTestId("reported-forms")).toBeVisible();
});

test.describe("a failed vocabulary read", () => {
  test.use({ tolerated: [`${api}/topic/t1/run/r1/vocabulary`] });

  test("leaves the fields and says the labels could not be read", async ({ page }) => {
    await stubRun(page, () => json({ error: "refused", code: "forbidden" }, 403));
    await page.goto("/topics/t1/topic-review/schema");
    await page.locator('button[data-group="batch"]').click();
    await expect(page.getByRole("heading", { name: "batch.material · labels could not be read" })).toBeVisible();
    await expect(page.getByText("no entries")).toHaveCount(0);
    await expect(page.locator('button[data-field="material_id"]')).toBeVisible();
    await expect(page.locator("button[data-label]")).toHaveCount(0);

    // Counts stay keyed by label id: clay is one value however it was printed.
    await page.locator('button[data-field="material_id"]').click();
    const stats = page.getByTestId("schema-field-stats");
    await expect(stats.getByRole("listitem")).toHaveText(["clay4", "glass1", "mud1", "slurry1"]);
    await expect(stats.getByText("Distinct values").locator("..").locator("dd")).toHaveText("4");
  });
});
