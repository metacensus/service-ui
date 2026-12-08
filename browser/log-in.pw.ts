import { axe, expect, test } from "./app";

test("log-in renders signed out and passes axe", async ({ page }) => {
  await page.goto("/log-in");
  await expect(page.getByRole("heading", { name: "Log in." })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  const { violations } = await axe(page).analyze();
  expect(violations).toEqual([]);
});
