import { axe, expect, test } from "./app";

test("not-found says what was missing and where to go", async ({ page }) => {
  await page.goto("/no-such-page");
  await expect(
    page.getByRole("heading", { name: "No evidence for this page." })
  ).toBeVisible();
  await expect(page.locator("main code")).toHaveText("/no-such-page");
  expect((await axe(page).analyze()).violations).toEqual([]);

  const home = page.getByRole("link", { name: "Back to the home page" });
  await expect(home).toHaveAttribute("href", /^https:\/\/[^/]+\/$/);

  await page.evaluate(() => {
    (window as unknown as { marker: boolean }).marker = true;
  });
  await page.getByRole("main").getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/log-in$/);
  expect(
    await page.evaluate(() => (window as unknown as { marker?: boolean }).marker)
  ).toBe(true);
});
