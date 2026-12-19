import { apiPrefix as api } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, settled, test } from "./app";
import { pdfSaying } from "./pdf";

test.use({ signedIn: true, tolerated: [`${api}/topic/t1/runs/r1/working-set`] });

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

const results = "Twelve of forty had the outcome in the first arm.";
const methods = "Participants were randomised to two arms of equal size.";
const evidence = [
  { key: "e1", kind: "Quote", ref: "", at: "Results", text: results },
  { key: "e2", kind: "Quote", ref: "", at: "Methods", text: methods },
];

type Rule = { rule: string; version: string; evidenceKeys: string[] };
/** A finding's cell `n` (or the field `serve` is given); `derivations` is left off for a result served before the field existed. */
type Cell = { evidenceKeys: string[]; derivations?: Rule[]; values?: unknown[] };

const alias: Rule = { rule: "normalizer_alias", version: "2", evidenceKeys: ["e2"] };
const total: Rule = { rule: "total_from_arms", version: "1", evidenceKeys: ["e1", "e2"] };

const number = (n: string) => ({ kind: "Number", number: n });

/** Serves a run whose findings each hold a cell `n` of 24, under a frame giving `n` the `mode`. */
const serve = async (page: Page, mode: string, findings: Cell[], field = "n") => {
  const run = {
    id: "r1",
    recorded: "2026-12-01T00:00:00Z",
    topicId: "t1",
    name: "run-1",
    papers: [{ paperId: "p1", publicationFileId: "f1", inputSha256: "" }],
    frames: [{ version: "s1", sha256: "", entities: [{ name: "finding", parent: "group", key: [], fields: [{ name: field, mode }] }] }],
  };
  const result = {
    id: "res1",
    topicId: "t1",
    runId: "r1",
    paperId: "p1",
    schemaVersion: "s1",
    evidence,
    rows: [
      { entity: "group", key: "g1", parentKey: "", cells: [{ field: "outcome_id", values: [{ kind: "Text", text: "outcome-a" }], evidenceKeys: [] }] },
      ...findings.map((cell, i) => ({
        entity: "finding",
        key: `f${i + 1}`,
        parentKey: "g1",
        cells: [{ field, values: cell.values ?? [number("24")], evidenceKeys: cell.evidenceKeys, ...(cell.derivations && { derivations: cell.derivations }) }],
      })),
    ],
  };
  await page.route(`**${api}/publication/pub1/file`, (route) =>
    route.fulfill(json({ items: [{ id: "f1", recorded: "2026-12-01T00:00:00Z", authorId: "u1", content: { publicationVersionId: "v1", sha256: "", name: "synthetic.pdf" } }] })),
  );
  await page.route(`**${api}/publication/pub1/file/f1`, (route) => route.fulfill({ contentType: "application/pdf", body: pdfSaying("A synthetic page.") }));
  await page.route(`**${api}/topic/t1/run`, (route) => route.fulfill(json({ items: [run] })));
  await page.route(new RegExp(`${api}/topic/t1/run/r1/result(\\?.*)?$`), (route) => route.fulfill(json({ items: [{ id: "res1", paperId: "p1", schemaVersion: "s1", rows: findings.length }] })));
  await page.route(`**${api}/topic/t1/run/r1/result/res1`, (route) => route.fulfill(json(result)));
  await page.route(`**${api}/topic/t1/run/r1/vocabulary`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/run/r1/review-set*`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/paper`, (route) =>
    route.fulfill(json({ items: [{ id: "p1", content: { topicId: "t1", publicationId: "pub1" }, publication: { title: "A synthetic paper" } }] })),
  );
};

/** Opens the evidence of the first finding's value `n`; the panel is the region the close button sits in. */
const openValue = async (page: Page, name = "24") => {
  await page.goto("/topics/t1/topic-review/data?mode=table");
  await page.getByText("A synthetic paper").first().click();
  await page.getByRole("treeitem").first().click();
  await page.getByRole("button", { name: name, exact: true }).click();
  const panel = page.locator("section", { has: page.getByRole("button", { name: "Close evidence" }) });
  await expect(panel).toBeVisible();
  return panel;
};

const reached = (panel: ReturnType<Page["locator"]>) => panel.getByRole("heading", { name: "How the engine reached this value" });
const quote = (panel: ReturnType<Page["locator"]>, text: string) => panel.getByRole("button", { name: new RegExp(text) });

test("a value made by one rule shows it on opening: its name, exact name and version, and the passages it used", async ({ page }) => {
  await serve(page, "computed", [{ evidenceKeys: [], derivations: [total] }]);
  const panel = await openValue(page);
  await expect(reached(panel)).toBeVisible();
  const step = panel.getByRole("listitem").filter({ hasText: "total from arms" }).first();
  await expect(step).toContainText("total from arms");
  await expect(step.locator("code")).toHaveText("total_from_arms");
  await expect(step).toContainText("version 1");
  await expect(step.getByRole("button")).toHaveCount(2);
  await expect(panel.getByText("These rules, in this order, made this value or reworded it.")).toBeVisible();
  await expect(panel.getByText("No source quote recorded")).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("several rules read as an ordered list in the order given, a name with no underscore shown once, an empty version left out", async ({ page }) => {
  await serve(page, "computed", [{ evidenceKeys: ["e1"], derivations: [alias, { rule: "pooled", version: "", evidenceKeys: ["e1"] }, total] }]);
  const panel = await openValue(page);
  const steps = panel.getByRole("list", { name: "Rules in the order applied" }).locator("> li");
  await expect(steps).toHaveCount(3);
  await expect(steps.nth(0)).toContainText("normalizer alias");
  await expect(steps.nth(1)).toContainText("pooled");
  await expect(steps.nth(1).locator("code")).toHaveCount(0);
  await expect(steps.nth(1)).not.toContainText("version");
  await expect(steps.nth(2)).toContainText("total from arms");
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("for a field the paper prints, the rules read as confirming the value", async ({ page }) => {
  await serve(page, "stated", [{ evidenceKeys: ["e1"], derivations: [alias] }]);
  const panel = await openValue(page);
  await expect(panel.getByText("The paper prints this value. These rules confirmed it, in this order.")).toBeVisible();
  await expect(panel.getByText(/made this value/)).toHaveCount(0);
});

test("a list field's rules are the cell's, said of its values", async ({ page }) => {
  await serve(page, "computed", [{ evidenceKeys: [], values: [number("24"), number("30")], derivations: [alias] }]);
  await page.goto("/topics/t1/topic-review/data?mode=table");
  await page.getByText("A synthetic paper").first().click();
  await page.getByRole("treeitem").first().click();
  await page.getByRole("button", { name: /24/ }).first().click();
  await expect(page.getByText("These rules, in this order, made these values or reworded them.")).toBeVisible();
});

test("a rule that names no passage says so", async ({ page }) => {
  await serve(page, "computed", [{ evidenceKeys: [], derivations: [{ rule: "normalizer_alias", version: "", evidenceKeys: [] }, total] }]);
  const panel = await openValue(page);
  await expect(panel.getByText("This rule names no passage.")).toHaveCount(1);
  await expect(panel.getByText("No source quote recorded")).toHaveCount(0);
});

test("a rule's passage opens in the paper as a source does, and the selected passage is marked wherever it shows", async ({ page }) => {
  await serve(page, "computed", [{ evidenceKeys: ["e1"], derivations: [alias, total] }]);
  const panel = await openValue(page);
  // The first source is selected on opening; a rule's passage selects in its place.
  const sourceCard = panel.getByRole("button", { name: new RegExp(results) }).first();
  await expect(sourceCard).toHaveAttribute("aria-pressed", "true");
  const methodsCard = panel.getByRole("list", { name: "Passages normalizer alias used" }).getByRole("button");
  await expect(methodsCard).toHaveAttribute("aria-pressed", "false");
  await methodsCard.click();
  await expect(methodsCard).toHaveAttribute("aria-pressed", "true");
  await expect(sourceCard).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Source text" }).click();
  await expect(page.getByText(methods).last()).toBeVisible();
  // The passage that is also the value's source shows once in full and after as a link to it, selected together.
  const links = panel.getByRole("list", { name: "Passages total from arms used" }).getByRole("button");
  const again = links.filter({ hasText: results });
  await expect(again).toContainText("shown above");
  await expect(again).toHaveAttribute("aria-pressed", "false");
  await again.click();
  await expect(sourceCard).toHaveAttribute("aria-pressed", "true");
  await expect(again).toHaveAttribute("aria-pressed", "true");
  await expect(methodsCard).toHaveAttribute("aria-pressed", "false");
});

// A result served before the field existed holds no `derivations`; one served with it holds an empty list. The app cannot tell them from a run that names no rule.
for (const [served, derivations] of [["without the field", undefined], ["with it empty", [] as Rule[]]] as const)
  test(`a value with a source and no rules, ${served}, shows its sources and never says that no rule was used`, async ({ page }) => {
    await serve(page, "read", [{ evidenceKeys: ["e1"], ...(derivations && { derivations }) }]);
    const panel = await openValue(page);
    await expect(panel.getByRole("heading", { name: "Sources" })).toBeVisible();
    await expect(quote(panel, results)).toBeVisible();
    await expect(reached(panel)).toHaveCount(0);
    await expect(panel.getByText(/no rule|none applied|rules applied/i)).toHaveCount(0);
    await expect(panel.getByText("No source quote recorded")).toHaveCount(0);
  });

test("a value with neither a source nor a rule says no source quote was recorded, and no more", async ({ page }) => {
  await serve(page, "free", [{ evidenceKeys: [] }]);
  const panel = await openValue(page);
  await expect(panel.getByText("No source quote recorded.")).toBeVisible();
  await expect(panel.getByText(/no rule|rules/i)).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("rules without a source of their own take its place: no Sources heading, and the first rule's passage is selected", async ({ page }) => {
  await serve(page, "computed", [{ evidenceKeys: [], derivations: [total] }]);
  const panel = await openValue(page);
  await expect(panel.getByRole("heading", { name: "Sources" })).toHaveCount(0);
  await expect(quote(panel, results)).toHaveAttribute("aria-pressed", "true");
});

test.describe("a value several findings share", () => {
  test("shows each set of rules with the findings that name it, and the findings that name none", async ({ page }) => {
    await serve(page, "computed", [
      { evidenceKeys: [], derivations: [alias] },
      { evidenceKeys: [], derivations: [total] },
      { evidenceKeys: [], derivations: [total] },
      { evidenceKeys: ["e1"] },
    ], "total_n");
    await page.goto("/topics/t1/topic-review/data?mode=table");
    await page.getByText("A synthetic paper").first().click();
    await page.getByRole("button", { name: "24", exact: true }).first().click();
    const panel = page.locator("section", { has: page.getByRole("button", { name: "Close evidence" }) });
    await expect(panel.getByText("Same on 4 findings")).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Findings 2, 3" })).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Finding 1" })).toBeVisible();
    await expect(panel.getByText("1 of 4 findings name no rule for this value.")).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
  });

  test("says the same on all findings once, when they agree", async ({ page }) => {
    await serve(page, "computed", [{ evidenceKeys: [], derivations: [alias] }, { evidenceKeys: [], derivations: [alias] }], "total_n");
    await page.goto("/topics/t1/topic-review/data?mode=table");
    await page.getByText("A synthetic paper").first().click();
    await page.getByRole("button", { name: "24", exact: true }).first().click();
    const panel = page.locator("section", { has: page.getByRole("button", { name: "Close evidence" }) });
    await expect(panel.getByText("Same on all 2 findings.")).toBeVisible();
    await expect(panel.getByRole("heading", { level: 4 })).toHaveCount(0);
  });
});

test("the passages are reached and opened by keyboard, and the panel fits a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await serve(page, "computed", [{ evidenceKeys: ["e1"], derivations: [alias] }]);
  const panel = await openValue(page);
  const card = panel.getByRole("list", { name: "Passages normalizer alias used" }).getByRole("button");
  await card.focus();
  await expect(card).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(card).toHaveAttribute("aria-pressed", "true");
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await settled(page);
  expect((await axe(page).analyze()).violations).toEqual([]);
});
