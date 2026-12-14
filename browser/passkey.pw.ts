import { apiPrefix as api } from "@metacensus/library-api";
import { passkeyReasons } from "../src/lib/passkey";
import { expect, test } from "./app";

type Create = { called: boolean; outcome?: "resolved" | "rejected" };

// Chromium (light), Firefox and WebKit run this spec without a virtual authenticator.
// The init script records what `navigator.credentials.create` did, so sign-up passes only
// when create resolved and the page reached the dashboard, or when create rejected or was
// never called and the sign-up status line, not a field error or an API error, shows one of
// the app's passkey reasons.
test("signing up reaches the dashboard or states a passkey reason", async ({ page }) => {
  await page.addInitScript(() => {
    const create: Create = { called: false };
    (window as unknown as { __passkeyCreate: Create }).__passkeyCreate = create;
    const container = window.CredentialsContainer?.prototype;
    const original = container?.create;
    if (!container || !original) return;
    container.create = async function (this: CredentialsContainer, options) {
      create.called = true;
      try {
        const credential = await original.call(this, options);
        create.outcome = "resolved";
        return credential;
      } catch (error) {
        create.outcome = "rejected";
        throw error;
      }
    };
  });
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Ada Lovelace");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Country").selectOption("GB");
  await page.getByLabel("Password", { exact: true }).fill("Correct-horse-9-battery");
  await page.getByLabel("Re-enter password").fill("Correct-horse-9-battery");
  await page.getByLabel("I confirm that I have read and understood the information.").check();
  await page.getByRole("button", { name: "Register" }).click();

  const line = page.locator("form .mc-status-line");
  const fieldAlerts = page.locator("form [role=alert]:not(.mc-status-line *)");
  await expect
    .poll(
      async () => {
        const create = await page.evaluate(() => (window as unknown as { __passkeyCreate: Create }).__passkeyCreate);
        const said = (await line.innerText().catch(() => "")).trim();
        const seen = `create ${JSON.stringify(create)}, url ${page.url()}, status line "${said}", ${await fieldAlerts.count()} field alerts`;
        if (create.outcome === "resolved" && /\/dashboard$/.test(page.url())) return "ok";
        const stated = [
          passkeyReasons.cancelled,
          passkeyReasons.failed,
          passkeyReasons.unsupported,
        ].includes(said as never);
        const field = (await fieldAlerts.count()) > 0;
        return create.outcome !== "resolved" && stated && !field ? "ok" : seen;
      },
      { message: "sign-up neither created a passkey and reached the dashboard nor stated why not", timeout: 15_000 }
    )
    .toBe("ok");
});

// With no passkey stored here, log-in asks first, and Continue read-only goes on.
test("logging in with a password reaches the dashboard read-only", async ({ page }) => {
  await page.route(`**${api}/login`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ token: "t", expiresIn: 900, refreshToken: "" }),
    })
  );
  await page.goto("/log-in");
  await page.getByLabel("Email").fill("test@example.com");
  await page.getByLabel("Password").fill("Correct-horse-9-battery");
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByRole("button", { name: "Continue read-only" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("button", { name: "Test User" })).toBeVisible();
});
