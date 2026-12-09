import { apiPrefix as api } from "@metacensus/api";
import { axe, expect, test } from "./app";

test.use({ signedIn: true });

test("the account menu opens by keyboard and logs out", async ({ page }) => {
  const calls: string[] = [];
  page.on("request", (request) => calls.push(new URL(request.url()).pathname));
  await page.goto("/dashboard");
  const account = page.getByRole("button", { name: "Test User" });
  await expect(account).toBeVisible();

  for (let tabs = 0; tabs < 20 && !(await account.evaluate((el) => el === document.activeElement)); tabs++)
    await page.keyboard.press("Tab");
  await expect(account).toBeFocused();
  await page.keyboard.press("Enter");
  const logOut = page.getByRole("menuitem", { name: "Log out" });
  await expect(logOut).toBeVisible();
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/log-in$/);
  expect(calls).toContain(`${api}/logout`);
});

test("the shell's links navigate without a document load", async ({ page }) => {
  const refreshes: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === `${api}/refresh`) refreshes.push(request.url());
  });
  await page.goto("/dashboard");
  await expect(page.getByRole("button", { name: "Test User" })).toBeVisible();
  await page.evaluate(() => {
    (window as unknown as { marker: boolean }).marker = true;
  });
  const marked = () =>
    page.evaluate(() => (window as unknown as { marker?: boolean }).marker === true);

  const header = page.getByRole("banner");
  const footer = page.getByRole("contentinfo");
  const steps = [
    { scope: header, name: "Topics", path: "/topics" },
    { scope: header, name: "Contributors", path: "/contributors" },
    { scope: header, name: "Dashboard", path: "/dashboard" },
    { scope: footer, name: "Topics", path: "/topics" },
    { scope: footer, name: "Contributors", path: "/contributors" },
    { scope: footer, name: "Dashboard", path: "/dashboard" },
  ];
  for (const { scope, name, path } of steps) {
    await scope.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(scope.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
    // The dashboard's empty state nests a link in a button, a gap that predates
    // the library: see the test.fail below.
    const sweep = path === "/dashboard" ? axe(page).disableRules("nested-interactive") : axe(page);
    expect((await sweep.analyze()).violations).toEqual([]);
    expect(await marked()).toBe(true);
  }

  await page.goto("/topics");
  await page.evaluate(() => {
    (window as unknown as { marker: boolean }).marker = true;
  });
  await header.getByRole("link", { name: /metacensus/i }).first().click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await marked()).toBe(true);
  expect(refreshes).toHaveLength(2);
});

// Tracked in #71's walk of the signed-in pages. Remove this test, and the
// disableRules above, once the dashboard's link is no longer inside a button.
test("the dashboard has no link inside a button", async ({ page }) => {
  test.fail();
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "View Topics" })).toBeVisible();
  const { violations } = await axe(page).withRules("nested-interactive").analyze();
  expect(violations).toEqual([]);
});
