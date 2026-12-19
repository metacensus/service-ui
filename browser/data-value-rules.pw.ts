import { apiPrefix as api } from "@metacensus/library-api";
import type { Locator, Page } from "@playwright/test";
import { axe, expect, settled, test } from "./app";
import { arm1, arm2, cases, fromArms, mg, number, printed, serve, total, unprinted, type Cell, type Rule } from "./valueRulesCases";

test.use({ signedIn: true, tolerated: [`${api}/topic/t1/runs/r1/working-set`] });

/** Serves one of the shared cases and opens its value; the panel is the region the close button sits in. */
const openCase = async (page: Page, name: keyof typeof cases, cell: Cell = cases[name].cell) => {
  const { field, mode, button } = cases[name];
  await serve(page, mode, [cell], field);
  return openValue(page, button);
};

const openValue = async (page: Page, name: string) => {
  await page.goto("/topics/t1/topic-review/data?mode=table");
  await page.getByText("A synthetic paper").first().click();
  await page.getByRole("treeitem").first().click();
  await page.getByRole("button", { name, exact: true }).click();
  const panel = page.locator("section", { has: page.getByRole("button", { name: "Close evidence" }) }).last();
  await expect(panel).toBeVisible();
  return panel;
};

const reached = (panel: Locator) => panel.getByRole("heading", { name: "How the extraction reached this value" });
const card = (panel: Locator, quote: string) => panel.getByRole("button", { name: new RegExp(quote) });
const steps = (panel: Locator) => panel.getByRole("list", { name: "Rules in the order applied" }).locator("> li");

test("a value made by one rule shows it on opening: its name, exact name and version, and the passages it used", async ({ page }) => {
  const panel = await openCase(page, "one-rule");
  await expect(reached(panel)).toBeVisible();
  await expect(panel.getByText("The extraction applied this rule to reach this value.")).toBeVisible();
  const step = steps(panel).first();
  await expect(step.getByRole("heading", { name: "total from arms" })).toBeVisible();
  await expect(step).toContainText(/Rule\s*total_from_arms\s*·\s*Version 1/);
  await expect(step.getByRole("list", { name: "Passages total from arms used" }).getByRole("button")).toHaveCount(2);
  await expect(card(panel, arm1)).toContainText("Showing in paper");
  await expect(card(panel, arm2)).toContainText("Show in paper");
  await expect(panel.getByText("No source quote recorded")).toHaveCount(0);
  // The tree's own rows label themselves with the value they hold, which is the tree's and not this panel's.
  expect((await axe(page).exclude(".mc-tree-item").analyze()).violations).toEqual([]);
});

test("several rules read as an ordered list in the order given, with the passages a later rule repeats linked to where they show", async ({ page }) => {
  const panel = await openCase(page, "two-rules");
  await expect(panel.getByText("The extraction applied these rules, in this order, to reach this value.")).toBeVisible();
  await expect(steps(panel)).toHaveCount(2);
  await expect(steps(panel).nth(0).getByRole("heading")).toHaveText("normalizer alias");
  await expect(steps(panel).nth(1).getByRole("heading")).toHaveText("vocabulary match");
  await expect(steps(panel).nth(0)).toContainText("Version 2");
  await expect(steps(panel).nth(1).getByRole("button")).toContainText("shown above");
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("for a field the paper prints, the rules read as confirming the value", async ({ page }) => {
  const panel = await openCase(page, "stated");
  await expect(panel.getByText("The paper prints this value. The extraction confirmed it with this rule.")).toBeVisible();
  await expect(panel.getByText(/to reach this value/)).toHaveCount(0);
});

test("a list field's rules are the cell's, said of its values", async ({ page }) => {
  await serve(page, "computed", [{ values: [number("40"), number("38")], evidenceKeys: [], derivations: [{ rule: "arm_size_reader", version: "1", evidenceKeys: ["e1", "e2"] }] }], "arm_sizes");
  await page.goto("/topics/t1/topic-review/data?mode=table");
  await page.getByText("A synthetic paper").first().click();
  await page.getByRole("treeitem").first().click();
  await page.getByRole("button", { name: /40/ }).first().click();
  await expect(page.getByText("The extraction applied this rule to reach these values.")).toBeVisible();
});

test("a rule that names no passage, or no version, says so", async ({ page }) => {
  const panel = await openCase(page, "no-passage");
  await expect(panel.getByText("The extraction names no passage for this rule.")).toHaveCount(1);
  await expect(steps(panel).first()).toContainText(/Rule\s*normalizer_alias\s*·\s*No version given/);
  await expect(panel.getByText("No source quote recorded")).toHaveCount(0);
});

test("a rule's passage opens in the paper as a source does, and the selected passage says so wherever it shows", async ({ page }) => {
  const panel = await openCase(page, "two-rules");
  // The value's source is shown in the paper on opening; a rule's passage takes its place.
  const source = card(panel, mg).first();
  await expect(source).toHaveAttribute("aria-pressed", "true");
  await expect(source).toContainText("Showing in paper");
  const own = panel.getByRole("list", { name: "Passages normalizer alias used" }).getByRole("button");
  await expect(own).toHaveAttribute("aria-pressed", "true");
  const again = panel.getByRole("list", { name: "Passages vocabulary match used" }).getByRole("button");
  await expect(again).toContainText("shown above");
  await again.click();
  await expect(again).toHaveAttribute("aria-pressed", "true");
  await expect(again).toContainText("Showing in paper");
});

test("a rule's passage other than the value's source takes the selection, and its text shows in the paper's Source text", async ({ page }) => {
  const panel = await openCase(page, "stated", { ...cases.stated.cell, derivations: [printed, { rule: "total_from_arms", version: "1", evidenceKeys: ["e1"] }] });
  const other = card(panel, arm1);
  await expect(other).toHaveAttribute("aria-pressed", "false");
  await expect(other).toContainText("Show in paper");
  await other.click();
  await expect(other).toHaveAttribute("aria-pressed", "true");
  await expect(other).toContainText("Showing in paper");
  await expect(card(panel, total).first()).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Source text" }).click();
  await expect(page.getByText(arm1).last()).toBeVisible();
});

// A result served before the field existed holds no `derivations`; one served with it holds an empty list. The app cannot tell them from a run that names no rule.
for (const [served, derivations] of [["without the field", undefined], ["with it empty", [] as Rule[]]] as const)
  test(`a value with a source and no rules, ${served}, shows its sources and never says that no rule was used`, async ({ page }) => {
    const panel = await openCase(page, "source-only", { ...cases["source-only"].cell, ...(derivations && { derivations }) });
    await expect(panel.getByRole("heading", { name: "Sources" })).toBeVisible();
    await expect(card(panel, mg)).toBeVisible();
    await expect(reached(panel)).toHaveCount(0);
    await expect(panel.getByText(/no rule|none applied|rules applied|rule behind/i)).toHaveCount(0);
    await expect(panel.getByText("No source quote recorded")).toHaveCount(0);
  });

test("a value with neither a source nor a rule says no source quote was recorded, and no more", async ({ page }) => {
  const panel = await openCase(page, "neither");
  await expect(panel.getByText("No source quote recorded.")).toBeVisible();
  await expect(panel.getByText(/no rule|rules/i)).toHaveCount(0);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("a value only rules made keeps its Sources section and says its rules hold the passages", async ({ page }) => {
  const panel = await openCase(page, "one-rule");
  await expect(panel.getByRole("heading", { name: "Sources" })).toBeVisible();
  await expect(panel.getByText("This value cites no passage of its own. The rules behind it are below.")).toBeVisible();
  await expect(panel.getByText("No source quote recorded")).toHaveCount(0);
  await expect(card(panel, arm1)).toHaveAttribute("aria-pressed", "true");
});

test.describe("a value several findings share", () => {
  const open = async (page: Page, findings: Cell[]) => {
    await serve(page, "computed", findings, "total_n");
    await page.goto("/topics/t1/topic-review/data?mode=table");
    await page.getByText("A synthetic paper").first().click();
    await page.getByRole("button", { name: "78", exact: true }).first().click();
    return page.locator("section", { has: page.getByRole("button", { name: "Close evidence" }) }).last();
  };
  const n78 = { values: [number("78")] };

  test("shows each set of rules with the findings that name it, and the findings that name none", async ({ page }) => {
    const panel = await open(page, [
      { ...n78, evidenceKeys: [], derivations: [printed] },
      { ...n78, evidenceKeys: [], derivations: [fromArms] },
      { ...n78, evidenceKeys: [], derivations: [fromArms] },
      { ...n78, evidenceKeys: ["e3"] },
    ]);
    await expect(panel.getByText("Same on 4 findings")).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Findings 2, 3" })).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Finding 1" })).toBeVisible();
    await expect(panel.getByText("1 of 4 findings name no rule for this value.")).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
  });

  test("says the same on all findings once, when they agree", async ({ page }) => {
    const panel = await open(page, [{ ...n78, evidenceKeys: [], derivations: [fromArms] }, { ...n78, evidenceKeys: [], derivations: [fromArms] }]);
    await expect(panel.getByText("Same on all 2 findings.")).toBeVisible();
    await expect(panel.getByRole("heading", { name: /^Findings? \d/ })).toHaveCount(0);
  });
});

test("the passages are reached and opened by keyboard, and the panel fits a narrow screen", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const panel = await openCase(page, "two-rules");
  const passage = panel.getByRole("list", { name: "Passages vocabulary match used" }).getByRole("button");
  await passage.focus();
  await expect(passage).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(passage).toHaveAttribute("aria-pressed", "true");
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await settled(page);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

for (const [width, height] of [[1440, 900], [1920, 1080], [390, 844]] as const)
  test(`pressing a rule's passage brings its line in the paper into view at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const panel = await openCase(page, "two-rules", { ...cases["two-rules"].cell, derivations: [{ rule: "normalizer_alias", version: "2", evidenceKeys: ["e4"] }, { rule: "total_from_arms", version: "1", evidenceKeys: ["e1"] }] });
    const own = card(panel, arm1);
    await own.scrollIntoViewIfNeeded();
    await own.click();
    await expect(own).toContainText("Showing in paper");
    // The paper finds the passage by its quote and marks it; the mark is the line itself.
    const line = page.getByRole("img", { name: `Cited passage: ${arm1}` });
    await expect(line).toBeVisible();
    await expect(line).toBeInViewport({ ratio: 0.99 });
    await expect(page.getByText("Not found")).toHaveCount(0);
    if (process.env.SHOTS) {
      // Settled: the scroll has stopped.
      let last = "";
      await expect.poll(async () => { const now = JSON.stringify(await line.boundingBox()); const same = now === last; last = now; return same; }).toBe(true);
      await page.screenshot({ path: `${process.env.SHOTS}/open-${width}x${height}.png` });
    }
  });

test("a source the paper does not print is marked not found, and its card says only that it is showing", async ({ page }) => {
  const panel = await openCase(page, "source-only", { ...cases["source-only"].cell, evidenceKeys: ["e5"] });
  const source = card(panel, unprinted);
  await expect(source).toContainText("Showing in paper");
  await expect(page.getByText("Not found")).toBeVisible();
  await expect(page.getByRole("img", { name: /Cited passage/ })).toHaveCount(0);
});
