import { apiPrefix as api } from "@metacensus/library-api";
import type { Page } from "@playwright/test";
import { passkeyReasons } from "../src/lib/passkey";
import { expect, test } from "./app";

type Call = { called: boolean; outcome?: "resolved" | "rejected" };

// Chromium (light), Firefox and WebKit run this spec without a virtual authenticator.
// The init script records what `navigator.credentials[method]` did. A ceremony passes when
// it resolved and the page reached the dashboard; when it rejected or was never called and
// the page shows one of the app's passkey reasons, not a field error or an API error; or
// when it is still open, as a browser's own prompt for a phone or security key stays until
// the person answers it, while the page says it is busy.
async function recording(page: Page, method: "create" | "get") {
  await page.addInitScript((method) => {
    const call: Call = { called: false };
    (window as unknown as { __passkey: Call }).__passkey = call;
    type Ceremony = (this: CredentialsContainer, options?: object) => Promise<Credential | null>;
    const container = window.CredentialsContainer?.prototype as unknown as Record<string, Ceremony> | undefined;
    const original = container?.[method];
    if (!container || !original) return;
    container[method] = async function (options) {
      call.called = true;
      try {
        const credential = await original.call(this, options);
        call.outcome = "resolved";
        return credential;
      } catch (error) {
        call.outcome = "rejected";
        throw error;
      }
    };
  }, method);
}

const reasons: string[] = [passkeyReasons.cancelled, passkeyReasons.failed, passkeyReasons.unsupported];

/** Polls until the ceremony's outcome passes as above; `said` reads what the page says, `busy` what it says while waiting. */
async function expectOutcome(page: Page, said: () => Promise<string>, busy: string, otherAlerts: () => Promise<number>) {
  const start = Date.now();
  await expect
    .poll(
      async () => {
        const call = await page.evaluate(() => (window as unknown as { __passkey: Call }).__passkey);
        const text = (await said().catch(() => "")).trim();
        const others = await otherAlerts();
        const seen = `${JSON.stringify(call)}, url ${page.url()}, says "${text}", ${others} other alerts`;
        if (call.outcome === "resolved" && /\/dashboard$/.test(page.url())) return "ok";
        if (call.outcome !== "resolved" && reasons.includes(text) && !others) return "ok";
        const open = call.called && call.outcome === undefined && text === busy && !others;
        return open && Date.now() - start > 5_000 ? "ok" : seen;
      },
      { message: "the passkey ceremony neither finished nor stated why not, nor stayed open", timeout: 15_000 }
    )
    .toBe("ok");
}

test("signing up reaches the dashboard, states a passkey reason, or waits on the browser's prompt", async ({ page }) => {
  await recording(page, "create");
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Ada Lovelace");
  await page.getByLabel("Email").fill("ada@example.invalid");
  await page.getByLabel("Country").selectOption("GB");
  await page.getByRole("button", { name: "Register" }).click();

  await expectOutcome(
    page,
    () => page.locator("form .mc-status-line").innerText(),
    "Registering…",
    () => page.locator("form [role=alert]:not(.mc-status-line *)").count()
  );
});

test("logging in reaches the dashboard, states a passkey reason, or waits on the browser's prompt", async ({ page }) => {
  await recording(page, "get");
  await page.route(`**${api}/login-challenge`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ challenge: Buffer.alloc(32, 7).toString("base64url") }),
    })
  );
  await page.goto("/log-in");
  const button = page.getByRole("button", { name: /Sign in with a passkey|Signing in…/ });
  await button.click();

  await expectOutcome(
    page,
    async () => ((await page.getByRole("alert").count()) ? page.getByRole("alert").innerText() : button.innerText()),
    "Signing in…",
    async () => 0
  );
});
