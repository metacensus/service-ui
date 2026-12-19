import { apiPrefix as api, type PropList, type TopicSigned } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { axe, expect, registerPasskey, settled, signUp, test } from "./app";

test.use({ signedIn: false, tolerated: [`${api}/topic/t1/prop`, `${api}/topic/t9/prop`] });

const json = (body: unknown) => ({ contentType: "application/json", body: JSON.stringify(body) });
const recorded = "2026-01-01T00:00:00Z";

/** Where the screenshots of each state go, when a person asks for them. */
const shots = process.env.SIGNING_SHOTS;
const shoot = (page: Page, name: string) => (shots ? page.screenshot({ path: `${shots}/${name}.png` }) : undefined);

/** Holds the device's answer to a signing prompt until the spec gives it: `answer` signs, `dismiss` is the member's cancel. */
async function holdDevice(page: Page) {
  type Ask = { answer: () => void; dismiss: () => void };
  await page.addInitScript(() => {
    const real = navigator.credentials.get.bind(navigator.credentials);
    const device = window as unknown as { ask?: Ask };
    navigator.credentials.get = (options) =>
      new Promise((resolve, reject) => {
        device.ask = {
          answer: () => real(options).then(resolve, reject),
          dismiss: () => reject(new DOMException("The prompt was dismissed.", "NotAllowedError")),
        };
      });
  });
  /** Gives the held prompt `how`, once the page has asked, and forgets it. */
  const give = async (how: keyof Ask) => {
    await page.waitForFunction(() => (window as unknown as { ask?: Ask }).ask);
    await page.evaluate((how) => {
      const device = window as unknown as { ask?: Ask };
      device.ask![how]();
      device.ask = undefined;
    }, how);
  };
  return { answer: () => give("answer"), dismiss: () => give("dismiss") };
}

async function asMember(page: Page) {
  const props: PropList = { items: [] };
  await page.route(`**${api}/topic/t1/prop?*`, (route) => route.fulfill(json(props)));
  await page.route(`**${api}/topic/t1/vote*`, (route) => route.fulfill(json({ items: [] })));
  await page.route(`**${api}/topic/t1/member`, (route) => route.fulfill(json({ items: [{ id: "u1" }] })));
  await page.route(`**${api}/user/u1`, (route) =>
    route.fulfill(json({ id: "u1", recorded, content: { name: "Test User", email: "test@example.com", country: "US" } }))
  );
}

for (const width of [1200, 400]) {
  test(`proposing a statement explains itself before, while and after the device asks, at ${width}px`, async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await registerPasskey(context, page, { firstPress: true });
    await asMember(page);
    let saved = 0;
    let refuse = false;
    await page.route(new RegExp(`${api}/topic/t1/prop$`), (route) => {
      if (route.request().method() !== "POST") return route.fallback();
      saved++;
      return refuse ? route.fulfill({ status: 500, contentType: "text/plain", body: "refused" }) : route.fallback();
    });
    await signUp(page);
    // Signing up signs with the device; only the writes after it wait on the spec.
    const device = await holdDevice(page);
    await page.goto("/topics/t1/topic-consensus-statements");
    await page.getByRole("button", { name: "Propose a statement", exact: true }).click();

    const dialog = page.getByRole("dialog");
    const propose = dialog.getByRole("button", { name: "Propose", exact: true });
    const line = dialog.getByRole("status").filter({ hasText: /./ }).last();
    await dialog.getByLabel("Statement", { exact: true }).fill("Creatine helps short-term memory.");

    // Before: the button's label names the act, it is a touch target, and one line says what the device will ask.
    await expect(dialog.getByText("Your device will ask for your fingerprint, face or PIN.")).toBeVisible();
    expect((await propose.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await shoot(page, `1-before-${width}`);

    // The first press that signs a record explains itself before the device asks.
    await propose.click();
    const explanation = page.getByRole("alertdialog", { name: "Your signature" });
    await expect(explanation).toContainText("That signs the statement, so anyone can check it came from you");
    await settled(page);
    await shoot(page, `2-first-press-${width}`);
    await explanation.getByRole("button", { name: "Continue" }).click();

    // While the device asks: one line, above the button on a phone, and the button keeps its colour and label.
    const waiting = dialog.getByText("Waiting for your passkey: confirm on this device.");
    await expect(waiting).toBeVisible();
    await expect(propose).toHaveAttribute("aria-busy", "true");
    await expect(propose).toHaveCSS("opacity", "1");
    await expect(propose).toContainText("Propose");
    const [above, button] = [await waiting.boundingBox(), await propose.boundingBox()];
    if (width < 640) expect(above!.y + above!.height).toBeLessThanOrEqual(button!.y);
    else expect(above!.y).toBeGreaterThanOrEqual(button!.y + button!.height);
    await shoot(page, `3-waiting-${width}`);
    await propose.click({ force: true });
    expect(saved).toBe(0);

    // A cancel is the member's choice: nothing saved, the text kept, the button ready.
    await device.dismiss();
    await expect(dialog.getByText("Not signed. Nothing was saved, and your text is kept.")).toBeVisible();
    await expect(dialog.getByRole("alert").filter({ hasText: /./ })).toHaveCount(0);
    await expect(dialog.getByLabel("Statement", { exact: true })).toHaveValue("Creatine helps short-term memory.");
    await expect(propose).not.toHaveAttribute("aria-busy", "true");
    await expect(propose).toBeEnabled();
    await shoot(page, `4-cancelled-${width}`);

    // The explanation shows once: the next press goes straight to the device, and a failed save says what was and was not saved.
    refuse = true;
    await propose.click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    await expect(waiting).toBeVisible();
    await device.answer();
    await expect(dialog.getByText("Your signature was made, but the statement was not saved.")).toBeVisible();
    await expect(dialog.getByRole("alert")).toContainText("Your text is kept.");
    await expect(dialog.getByLabel("Statement", { exact: true })).toHaveValue("Creatine helps short-term memory.");
    await expect(line).not.toContainText("Waiting");
    expect(saved).toBe(1);
    await shoot(page, `5-save-failed-${width}`);
    expect((await axe(page).analyze()).violations).toEqual([]);
  });
}

test("a topic whose question is not saved offers only the question, and says what was saved", async ({ context, page }) => {
  await registerPasskey(context, page);
  const topic: TopicSigned = { id: "t9", recorded, content: { name: "Sleep", description: "How sleep shapes memory." } };
  await page.route(new RegExp(`${api}/topic$`), (route) =>
    route.request().method() === "POST" ? route.fulfill(json(topic)) : route.fallback()
  );
  await page.route(new RegExp(`${api}/topic/t9/prop$`), (route) =>
    route.fulfill({ status: 500, contentType: "text/plain", body: "refused" })
  );
  await signUp(page);
  await page.goto("/topics");
  await page.getByRole("button", { name: "Create topic" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText(
      "Your device will ask for your fingerprint, face or PIN twice: once for the topic, once for its question."
    )
  ).toBeVisible();
  await dialog.getByLabel("Name").fill("Sleep");
  await dialog.getByLabel("Description").fill("How sleep shapes memory.");
  await dialog.getByLabel("Question").fill("Does sleep help memory?");
  await dialog.getByRole("button", { name: "Create topic" }).click();

  await expect(dialog.getByRole("alert")).toHaveText(
    "The topic was created. Its question was not saved, and your text is kept. Proposing it asks for your passkey once."
  );
  await expect(dialog.getByRole("button", { name: "Propose question" })).toBeEnabled();
  await expect(dialog.getByRole("button", { name: "Create topic" })).toHaveCount(0);
  await expect(dialog.getByLabel("Question")).toHaveValue("Does sleep help memory?");
});
