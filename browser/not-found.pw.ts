import { apiPrefix as api } from "@metacensus/library-api";
import { axe, expect, mark, survived, test } from "./app";

test.describe("signed in", () => {
  test.use({ signedIn: true });

  test("a missing page leads back to the dashboard", async ({ page }) => {
    await page.goto("/no-such-page");
    const back = page.getByRole("link", { name: "Back to dashboard" });
    await expect(back).toHaveAttribute("href", "/dashboard");
    await expect(page.getByRole("link", { name: "Log in" })).toHaveCount(0);
    await mark(page);
    await back.click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(await survived(page)).toBe(true);
  });
});

test("a failed session check leaves both public exits available", async ({ page }) => {
  await page.route(`**${api}/refresh`, (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto("/no-such-page");
  await expect(page.getByRole("link", { name: "Back to the home page" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Log in" })).toBeVisible();
});

test("not-found says what was missing and where to go", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(
    page.getByRole("heading", { name: "No evidence for this page." })
  ).toBeVisible();
  await expect(page.locator("main code")).toHaveText("/no-such-page");
  expect((await axe(page).analyze()).violations).toEqual([]);

  const home = page.getByRole("link", { name: "Back to the home page" });
  await expect(home).toHaveAttribute("href", /^https:\/\/[^/]+\/$/);

  await mark(page);
  await page.getByRole("main").getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/log-in$/);
  expect(await survived(page)).toBe(true);
});
