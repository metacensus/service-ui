import { apiPrefix as api } from "@metacensus/library-api";
import { axe, expect, test } from "./app";

test.use({
  signedIn: true,
  viewport: { width: 375, height: 812 },
  // A topic with no protocol answers 404.
  tolerated: [`${api}/topic/t1/protocol`],
});

test("on a phone the step bar keeps one row, scrolls sideways and shows the current step either way", async ({ page }) => {
  // The statements page and the dashboard, each with nothing in it.
  await page.route(new RegExp(`${api}/topic/t1/(prop|vote|member|paper)(\\?.*)?$`), (route) =>
    route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) })
  );
  await page.route(`**${api}/topic/t1/protocol`, (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto("/topics/t1/topic-consensus-statements");
  const bar = page.getByRole("navigation", { name: "Topic stages" });
  const dashboard = bar.getByRole("link", { name: "Dashboard" });
  const current = bar.getByRole("link", { name: "Statements" });
  await expect(current).toHaveAttribute("aria-current", "page");

  const [dash, cur] = [await dashboard.boundingBox(), await current.boundingBox()];
  expect(cur!.y).toBe(dash!.y);
  expect(await bar.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  await expect(current).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect((await axe(page).analyze()).violations).toEqual([]);

  // A DOM click, which, unlike Playwright's, scrolls nothing into view itself.
  await dashboard.evaluate((link: HTMLElement) => link.click());
  await expect(dashboard).toHaveAttribute("aria-current", "page");
  await expect(dashboard).toBeInViewport({ ratio: 1 });
});
