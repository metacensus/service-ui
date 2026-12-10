import { axe, expect, test } from "./app";

test("log-in renders and passes axe", async ({ page }, testInfo) => {
  await page.goto("/log-in");
  await expect(page.getByRole("heading", { name: "Log in." })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  const dark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches
  );
  expect(dark).toBe(testInfo.project.name === "dark");
  const { violations } = await axe(page).analyze();
  expect(violations).toEqual([]);
});

test("signed out, an authenticated route leads to log-in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/log-in$/);
});
