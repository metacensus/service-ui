import { axe, expect, test } from "./app";

test("log-in renders signed out and passes axe", async ({ page }, testInfo) => {
  await page.goto("/log-in");
  await expect(page.getByRole("heading", { name: "Log in." })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  // Signed out: the page stays on the form rather than moving on to the dashboard.
  await expect(page).toHaveURL(/\/log-in$/);
  const dark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches
  );
  expect(dark).toBe(testInfo.project.name === "dark");
  const { violations } = await axe(page).analyze();
  expect(violations).toEqual([]);
});
