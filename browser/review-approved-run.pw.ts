import { apiPrefix as api } from "@metacensus/library-api";
import { axe, expect, test } from "./app";
import { act, json, serveApprovedRun, type Removal } from "./approvedRunApi";

test.use({ signedIn: true });

const removed: Removal = { paperId: "p2", why: "A letter, not a study", acts: [act("u2", "Confirmed", "2026-12-01T17:00:00Z")] };

test("Review covers the approved papers only, by default, and counts items against the whole run", async ({ page }) => {
  await serveApprovedRun(page, { revision: 2, removed: [removed] });
  await page.goto("/topics/t1/topic-review");
  const only = page.getByLabel("Approved papers only");
  await expect(only).toBeChecked();
  await expect(page.getByText("Showing 3 of 3")).toBeVisible();
  await expect(page.getByTestId("to-check")).toContainText("3 of 4");
  expect((await axe(page).analyze()).violations).toEqual([]);

  await only.uncheck();
  await expect(page.getByText("Showing 4 of 4")).toBeVisible();
  await expect(page.getByTestId("to-check")).toContainText("4 of 4");
  await only.check();
  await expect(page.getByText("Showing 3 of 3")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/working set|set aside|membership/i);
});

test("Review offers no approved-papers choice, and lists every paper, while the run has no approved version", async ({ page }) => {
  await serveApprovedRun(page, { revision: 0 });
  await page.goto("/topics/t1/topic-review");
  await expect(page.getByText("Showing 4 of 4")).toBeVisible();
  await expect(page.getByLabel("Approved papers only")).toHaveCount(0);
});

test.describe("when no API serves the approved version", () => {
  test.use({ tolerated: [`${api}/topic/t1/run/r1/approved-run`] });
  test("Review lists every paper", async ({ page }) => {
  await serveApprovedRun(page, { revision: 2, removed: [removed] });
  await page.route(`**${api}/topic/t1/run/r1/approved-run*`, (route) => route.fulfill(json({ error: "not implemented", code: "unimplemented" }, 501)));
  await page.goto("/topics/t1/topic-review");
  await expect(page.getByText("Showing 4 of 4")).toBeVisible();
  await expect(page.getByLabel("Approved papers only")).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(/approved version could not be loaded/i);
  });
});

test.describe("a failed read of the approved version", () => {
  test.use({ tolerated: [`${api}/topic/t1/run/r1/approved-run`] });

  test("shows the could-not-be-loaded box, with the choice to review every paper", async ({ page }) => {
    await serveApprovedRun(page, { revision: 2, removed: [removed] });
    await page.route(`**${api}/topic/t1/run/r1/approved-run*`, (route) => route.fulfill(json({ error: "boom", code: "internal" }, 500)));
    await page.goto("/topics/t1/topic-review");
    await expect(page.getByText(/approved version could not be loaded/i)).toBeVisible();
    await page.getByLabel("Approved papers only").uncheck();
    await expect(page.getByText("Showing 4 of 4")).toBeVisible();
  });
});

test("a task of a removed paper says the paper is out of the approved version", async ({ page }) => {
  await serveApprovedRun(page, { revision: 2, removed: [removed] });
  await page.goto(`/topics/t1/topic-review/units/${encodeURIComponent("p2 k0")}`);
  await expect(page.getByTestId("task-page-message")).toContainText("approved version");
});
