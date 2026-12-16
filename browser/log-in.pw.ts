import { apiPrefix as api } from "@metacensus/library-api";
import { keyId } from "@metacensus/library-api/signing";
import type { Page } from "@playwright/test";
import { passkeyReasons } from "../src/lib/passkey";
import { axe, expect, registerPasskey, settled, test } from "./app";

test("log-in renders and passes axe", async ({ page }, testInfo) => {
  await page.goto("/log-in");
  await expect(page.getByRole("heading", { name: "Log in." })).toBeVisible();
  await expect(page.getByLabel("Email")).toBeVisible();
  const dark = await page.evaluate(
    () => matchMedia("(prefers-color-scheme: dark)").matches
  );
  expect(dark).toBe(testInfo.project.name === "dark");
  const { violations } = await axe(page).analyze();
  expect(violations).toEqual([]);
});

test("signed out, an authenticated route leads to log-in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/log-in$/);
});

test.describe("rate limited", () => {
  test.use({ tolerated: [`${api}/login`] });

  test("a refused log-in names the limit and when to try again", async ({ page }) => {
    await page.route(`**${api}/login`, (route) =>
      route.fulfill({ status: 429, headers: { "Retry-After": "45" }, contentType: "text/plain", body: "rate_limited" })
    );
    await page.goto("/log-in");
    await page.getByLabel("Email").fill("test@example.com");
    await page.getByLabel("Password").fill("Correct-horse-9-battery");
    await page.getByRole("button", { name: "Log in" }).click();

    await expect(page.getByRole("alert")).toHaveText(/rate limit.*Try again in 45 seconds/);
  });
});

async function passkey() {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", privateKey)).toString("base64");
  return { pkcs8, kid: await keyId(publicKey) };
}

async function authenticator(page: Page, ...pkcs8s: string[]) {
  const { cdp, authenticatorId } = await registerPasskey(page.context(), page);
  for (const [i, privateKey] of pkcs8s.entries())
    await cdp.send("WebAuthn.addCredential", {
      authenticatorId,
      credential: {
        credentialId: Buffer.from(`credential-${i}`).toString("base64"),
        isResidentCredential: true,
        rpId: "localhost",
        privateKey,
        userHandle: Buffer.from(`user-${i}`).toString("base64"),
        signCount: 0,
      },
    });
}

async function logInAs(page: Page, kid: string) {
  await page.route(`**${api}/login`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ token: "t", expiresIn: 900, refreshToken: "" }),
    })
  );
  await page.route(`**${api}/self`, (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        id: "u1",
        recorded: "2026-01-01T00:00:00Z",
        content: { name: "Test User", email: "test@example.com", country: "US" },
        userSignature: { keyId: kid },
      }),
    })
  );
  await page.goto("/log-in");
  await page.getByLabel("Email").fill("test@example.com");
  await page.getByLabel("Password").fill("Correct-horse-9-battery");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByRole("heading", { name: "No passkey in this browser." })).toBeVisible();
}

const storedPasskey = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open("metacensus-store");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          if (!db.objectStoreNames.contains("metacensus")) return resolve(null);
          const read = db.transaction("metacensus").objectStore("metacensus").get("passkey");
          read.onsuccess = () => resolve(read.result ?? null);
          read.onerror = () => reject(read.error);
        };
      })
  );

test.describe("a browser without the account's passkey", () => {
  test("asks before sign-in completes, and passes axe", async ({ page }) => {
    await logInAs(page, (await passkey()).kid);

    await expect(page.getByText("signing in here is read-only")).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);
  });

  test("Use a passkey recovers the account's, stores it and reaches the dashboard", async ({ page }) => {
    const mine = await passkey();
    await authenticator(page, mine.pkcs8);
    await logInAs(page, mine.kid);

    await page.getByRole("button", { name: "Use a passkey" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    expect(await storedPasskey(page)).toMatchObject({ publicKey: expect.any(String) });
  });

  test("Use a passkey refuses another account's and stays on the step", async ({ page }) => {
    await authenticator(page, (await passkey()).pkcs8);
    await logInAs(page, (await passkey()).kid);

    await page.getByRole("button", { name: "Use a passkey" }).click();

    await expect(page.getByRole("alert")).toHaveText(passkeyReasons.notAccount);
    await expect(page.getByRole("heading", { name: "No passkey in this browser." })).toBeVisible();
    expect(await storedPasskey(page)).toBeNull();
    expect((await axe(page).analyze()).violations).toEqual([]);
  });

  test("with no passkey at all, Continue read-only reaches the dashboard, whose key control names the way out", async ({
    page,
  }) => {
    await authenticator(page);
    await logInAs(page, (await passkey()).kid);

    await page.getByRole("button", { name: "Continue read-only" }).click();

    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("button", { name: "Test User" })).toBeVisible();
    const key = page.getByRole("button", { name: "No key on this device" });
    await key.click();
    await expect(page.getByRole("dialog", { name: "Your passkey" })).toContainText(passkeyReasons.unset);
    await expect(page.getByRole("dialog", { name: "Your passkey" })).toContainText("choose Use a passkey");
    await settled(page);
    expect((await axe(page).analyze()).violations).toEqual([]);
  });

  test("Log out ends the session and returns to the form", async ({ page }) => {
    await logInAs(page, (await passkey()).kid);

    const loggedOut = page.waitForRequest(`**${api}/logout`);
    await page.getByRole("button", { name: "Log out" }).click();
    await loggedOut;

    await expect(page.getByRole("heading", { name: "Log in." })).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue("");
    await expect(page.getByLabel("Password")).toHaveValue("");
  });

  test("Use a passkey with none to offer keeps the step up and says why", async ({ page }) => {
    await authenticator(page);
    await logInAs(page, (await passkey()).kid);

    await page.getByRole("button", { name: "Use a passkey" }).click();

    const alert = page.getByRole("alert");
    await expect(alert).toBeVisible();
    expect([passkeyReasons.cancelled, passkeyReasons.failed]).toContain(await alert.innerText());
    await expect(page.getByRole("heading", { name: "No passkey in this browser." })).toBeVisible();
    expect(await storedPasskey(page)).toBeNull();
  });
});

test("at 375 px log-in's header keeps the full lockup", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/log-in");
  const home = page.getByRole("banner").locator(".mc-header-home");
  const lockup = (await home.locator("svg").boundingBox())!;
  expect(lockup.width).toBeGreaterThan(28);
  expect((await home.boundingBox())!.width).toBeGreaterThanOrEqual(lockup.width - 0.5);
});
