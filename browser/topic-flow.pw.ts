import { apiPrefix as api } from "@metacensus/library-api";
import { axe, expect, test } from "./app";

test.use({ signedIn: true, viewport: { width: 375, height: 812 } });

test("on a phone the step bar keeps one row, scrolls sideways and shows the current step", async ({ page }) => {
  for (const path of ["prop", "vote"])
    await page.route(`**${api}/topic/t1/${path}`, (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) })
    );
  await page.goto("/topics/t1/topic-consensus-statements");
  const bar = page.getByRole("navigation", { name: "Topic stages" });
  const dashboard = bar.getByRole("link", { name: "Dashboard" });
  const current = bar.getByRole("link", { name: "Statements" });
  await expect(current).toHaveAttribute("aria-current", "page");

  const [first, last] = [await dashboard.boundingBox(), await current.boundingBox()];
  expect(last!.y).toBe(first!.y);
  expect(await bar.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(current).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await axe(page).analyze()).violations).toEqual([]);
});
