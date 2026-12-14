import {
  apiPrefix as api,
  Prop_Type,
  type PropList,
  type VoteList,
} from "@metacensus/library-api";
import type { Locator, Page } from "@playwright/test";
import { axe, expect, test } from "./app";

test.use({ signedIn: true });

const recorded = "2026-01-01T00:00:00Z";
const statement = "Creatine improves short-term memory in adults.";
const props: PropList = {
  items: [
    { id: "s1", recorded, authorId: "u1", content: { topicId: "t1", type: Prop_Type.Statement, description: statement } },
  ],
};
const votes: VoteList = { items: [] };
const user = { id: "u1", recorded, content: { name: "Test User", email: "test@example.com", country: "US" } };
const stubMembers = async (page: Page, origin: string, items: { id: string }[]) => {
  await page.route(`${origin}${api}/topic/t1/member`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items }) })
  );
  await page.route(`${origin}${api}/user/u1`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(user) })
  );
};

/** Where `words` start within the element's text, in the viewport. */
const startOf = (element: Locator, words: string) =>
  element.evaluate((node, words) => {
    const text = node.firstChild!;
    const range = document.createRange();
    range.setStart(text, text.textContent!.indexOf(words));
    const { x, y, height } = range.getBoundingClientRect();
    return { x: x + 1, y: y + height / 2 };
  }, words);

test("a drag past the statement's edge highlights the words it selected, whatever the position", async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route(`${origin}${api}/topic/t1/prop`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(props) })
  );
  await page.route(`${origin}${api}/topic/t1/vote*`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(votes) })
  );
  await stubMembers(page, origin, [{ id: "u1" }]);
  await page.goto("/topics/t1/topic-consensus-statements");
  await page.getByRole("button", { name: "Vote", exact: true }).click();

  const dialog = page.getByRole("dialog");
  const forVote = dialog.getByRole("radio", { name: /^For\b/ });
  await forVote.check();

  const quoted = dialog.getByText(statement);
  const start = await startOf(quoted, "short-term");
  const box = (await quoted.boundingBox())!;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 8, start.y, { steps: 5 });
  await page.mouse.up();

  const mark = dialog.locator("mark");
  await expect(mark).toHaveText("short-term memory in adults.");
  const [highlight, ground] = await mark.evaluate((node) => [
    getComputedStyle(node).backgroundColor,
    getComputedStyle(node.closest("dialog")!).backgroundColor,
  ]);
  expect(highlight).not.toBe("rgba(0, 0, 0, 0)");
  expect(highlight).not.toBe(ground);
  await expect(dialog.getByText("Citing “short-term memory in adults.”")).toBeVisible();
  await expect(forVote).toBeChecked();

  expect((await axe(page).analyze()).violations).toEqual([]);
});

test("only a member can propose a statement, and anyone can vote", async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  await page.route(`${origin}${api}/topic/t1/prop`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(props) })
  );
  await page.route(`${origin}${api}/topic/t1/vote*`, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(votes) })
  );
  await stubMembers(page, origin, []);
  const read = page.waitForResponse(`${origin}${api}/topic/t1/member`);
  await page.goto("/topics/t1/topic-consensus-statements");
  await read;
  await expect(page.getByRole("button", { name: "Vote", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Propose a statement", exact: true })).toHaveCount(0);

  await page.unroute(`${origin}${api}/topic/t1/member`);
  await stubMembers(page, origin, [{ id: "u1" }]);
  await page.reload();
  await expect(page.getByRole("button", { name: "Propose a statement", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Vote", exact: true })).toBeVisible();
});
