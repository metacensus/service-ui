import { apiPrefix as api } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import type { AgentReply } from "../src/features/workbench/chat/seam";
import { NOT_CONNECTED } from "../src/features/workbench/chat/seam";
import { createFake } from "../src/features/workbench/fake/fake";
import { serveFake } from "../src/features/workbench/fake/serve";
import { axe, expect, test } from "./app";

test.use({ signedIn: true, viewport: { width: 1440, height: 900 } });

const width = async (page: Page, name: string, role: "complementary" | "region") =>
  (await page.getByRole(role, { name }).boundingBox())!.width;

async function open(page: Page, path: string, script?: AgentReply[][]) {
  if (script) await page.addInitScript((s) => ((window as { workbenchScript?: AgentReply[][] }).workbenchScript = s), script);
  // as2's result names its studies' papers.
  await page.route(`**${api}/topic/t1/paper`, (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ items: [] }) }));
  await serveFake(page, createFake());
  await page.goto(path);
}

test("the chat is a 400px pane beside the canvas, and folds to a 48px rail only at the member's hand", async ({ page }) => {
  await open(page, "/topics/t1/topic-workbench/as2");
  await expect(page.getByRole("heading", { name: "Risk by dose", level: 1 })).toBeVisible();

  const chat = await width(page, "Stats agent", "complementary");
  const canvas = await width(page, "Canvas", "region");
  expect(chat).toBe(400);
  expect(canvas).toBeGreaterThan(800);
  expect((await axe(page).analyze()).violations).toEqual([]);

  await page.getByRole("button", { name: "Fold Stats agent" }).click();
  expect(await width(page, "Stats agent", "complementary")).toBe(48);
  expect(await width(page, "Canvas", "region")).toBe(canvas + 352);
  await expect(page.getByRole("button", { name: "Open Stats agent" })).toBeFocused();

  await page.getByRole("button", { name: "Open Stats agent" }).click();
  expect(await width(page, "Stats agent", "complementary")).toBe(400);
  await expect(page.getByRole("textbox", { name: "Message the agent" })).toBeFocused();
});

test("the thread starts empty, with three suggestions above a composer that is never disabled", async ({ page }) => {
  await open(page, "/topics/t1/topic-workbench/as2");
  const chat = page.getByRole("complementary", { name: "Stats agent" });

  await expect(chat.getByRole("heading", { name: "Stats agent" })).toBeVisible();
  await expect(chat.getByText("Python · fixed")).toBeVisible();
  await expect(chat.getByRole("list", { name: "Thread" }).getByRole("listitem")).toHaveCount(0);
  await expect(chat.getByRole("list", { name: "Suggestions" }).getByRole("button")).toHaveCount(3);
  await expect(chat.getByRole("textbox", { name: "Message the agent" })).toBeEnabled();
  await expect(chat.getByRole("button", { name: "Send" })).toBeEnabled();

  const composer = (await chat.getByRole("textbox", { name: "Message the agent" }).boundingBox())!;
  const pane = (await chat.boundingBox())!;
  expect(pane.y + pane.height - (composer.y + composer.height)).toBeLessThan(80);
});

test("until a chat route exists, the agent answers that it is not connected", async ({ page }) => {
  await open(page, "/topics/t1/topic-workbench/as2");
  const chat = page.getByRole("complementary", { name: "Stats agent" });

  await chat.getByRole("textbox", { name: "Message the agent" }).fill("Which studies pool?");
  await chat.getByRole("button", { name: "Send" }).click();

  const thread = chat.getByRole("list", { name: "Thread" });
  const mine = thread.getByRole("listitem").filter({ hasText: "Which studies pool?" });
  await expect(mine).toBeVisible();
  await expect(thread.getByText(NOT_CONNECTED)).toBeVisible();
  await expect(chat.getByRole("list", { name: "Suggestions" })).toHaveCount(0);
  await expect(chat.getByRole("textbox", { name: "Message the agent" })).toHaveValue("");

  const message = (await mine.boundingBox())!;
  const list = (await thread.boundingBox())!;
  expect(list.x + list.width - (message.x + message.width)).toBeLessThan(20);
  expect(message.width).toBeLessThan(list.width / 2);
});

test("a scripted agent's proposal is a full-width block, and its fill lands in the composer", async ({ page }) => {
  await open(page, "/topics/t1/topic-workbench/as2", [
    [
      { kind: "proposal", patch: { question: "Risk by dose, adults" }, effect: "Narrows the question to adults." },
      { kind: "fill", text: "Apply it" },
    ],
  ]);
  const chat = page.getByRole("complementary", { name: "Stats agent" });
  await chat.getByRole("list", { name: "Suggestions" }).getByRole("button").first().click();

  const block = chat.getByRole("listitem", { name: "Proposal" });
  await expect(block).toContainText("Narrows the question to adults.");
  const thread = (await chat.getByRole("list", { name: "Thread" }).boundingBox())!;
  expect((await block.boundingBox())!.width).toBeGreaterThan(thread.width - 40);
  await expect(chat.getByRole("textbox", { name: "Message the agent" })).toHaveValue("Apply it");
});

test("a new exploration shows its sandbox from the address and is held until its selection is complete", async ({ page }) => {
  await open(page, "/topics/t1/topic-workbench/new?run=run-1&sandbox=r");
  await expect(page.getByRole("heading", { name: "New exploration", level: 1 })).toBeVisible();
  await expect(page.getByText("R · fixed")).toBeVisible();
  await expect(page.getByRole("region", { name: "Your data" })).toContainText("Not set");
  await expect(page).toHaveURL(/\/topic-workbench\/new\?run=run-1&sandbox=r$/);
});

test("reopened with no run and no sandbox in the address, the chip offers the choice", async ({ page }) => {
  await open(page, "/topics/t1/topic-workbench/as1");
  await page.getByRole("combobox", { name: "Sandbox" }).selectOption("r");
  await expect(page).toHaveURL(/\/topic-workbench\/as1\?sandbox=r$/);
  await expect(page.getByText("R · fixed")).toBeVisible();
});
