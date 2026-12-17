import { apiPrefix as api } from "@metacensus/library-api";
import { keyId } from "@metacensus/library-api/signing";
import type { Page, Route } from "@playwright/test";
import { passkeyReasons } from "../src/lib/passkey";
import { axe, expect, settled, test } from "./app";

test("log-in renders and passes axe", async ({ page }, testInfo) => {
  await page.goto("/log-in");
  await expect(page.getByRole("heading", { name: "Log in." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in with a passkey" })).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(page.getByText("This device then keeps no key")).toBeVisible();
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

async function passkey() {
  const { privateKey, publicKey } = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  );
  const pkcs8 = Buffer.from(await crypto.subtle.exportKey("pkcs8", privateKey)).toString("base64");
  return { pkcs8, kid: await keyId(publicKey) };
}

/** A virtual authenticator holding `pkcs8s`: this device's, or with `cable` a phone's over its QR code. */
async function authenticator(page: Page, transport: "internal" | "cable", ...pkcs8s: string[]) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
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

const json = (body: unknown) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });

/** The API: a login challenge, a login answered `login`, and `/self` naming `kid` as the sign-up key. */
async function serve(page: Page, kid: string, login: Parameters<Route["fulfill"]>[0] = json({ token: "t", expiresIn: 900, refreshToken: "" })) {
  await page.route(`**${api}/login-challenge`, (route) =>
    route.fulfill(json({ challenge: Buffer.alloc(32, 7).toString("base64url") }))
  );
  await page.route(`**${api}/login`, (route) => route.fulfill(login));
  await page.route(`**${api}/self`, (route) =>
    route.fulfill(
      json({
        id: "u1",
        recorded: "2026-01-01T00:00:00Z",
        content: { name: "Test User", email: "test@example.invalid", country: "US" },
        userSignature: { keyId: kid },
      })
    )
  );
  // Once signed in, a document load resumes the session.
  await page.route(`**${api}/refresh`, (route) => route.fulfill(json({ token: "t", expiresIn: 900, refreshToken: "" })));
}

const signIn = (page: Page) => page.getByRole("button", { name: "Sign in with a passkey" }).click();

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

test("this device's passkey signs in by keyboard alone, and the session signs with it", async ({ page }) => {
  const mine = await passkey();
  await authenticator(page, "internal", mine.pkcs8);
  await serve(page, mine.kid);
  await page.goto("/log-in");

  const button = page.getByRole("button", { name: "Sign in with a passkey" });
  for (let tabs = 0; tabs < 20 && !(await button.evaluate((el) => el === document.activeElement)); tabs++)
    await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await storedPasskey(page)).toEqual({ credentialId: expect.anything(), publicKey: expect.any(String) });
  await expect(page.getByRole("button", { name: "Key set up" })).toBeVisible();
});

test("a phone signs in, this device keeps only which key signs, and the key control says another device signs", async ({
  page,
}) => {
  const phone = await passkey();
  await authenticator(page, "cable", phone.pkcs8);
  await serve(page, phone.kid);
  await page.goto("/log-in");

  await signIn(page);

  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await storedPasskey(page)).toEqual({
    credentialId: expect.anything(),
    publicKey: expect.any(String),
    otherDevice: true,
  });
  const key = page.getByRole("button", { name: "Signing with another device" });
  await key.click();
  await expect(page.getByRole("dialog", { name: "Your passkey" })).toContainText("asks it");
  await settled(page);
  expect((await axe(page).analyze()).violations).toEqual([]);
});

test.describe("refused", () => {
  test.use({ tolerated: [`${api}/login`] });

  test("a passkey no account holds says so and stays on log-in", async ({ page }) => {
    const theirs = await passkey();
    await authenticator(page, "internal", theirs.pkcs8);
    await serve(page, theirs.kid, { status: 401, contentType: "text/plain", body: "unauthenticated" });
    await page.goto("/log-in");

    await signIn(page);

    await expect(page.getByRole("alert")).toHaveText(/No MetaCensus account holds that passkey/);
    await expect(page.getByRole("button", { name: "Sign in with a passkey" })).toBeEnabled();
    expect(await storedPasskey(page)).toBeNull();
    expect((await axe(page).analyze()).violations).toEqual([]);
  });

  test("a refused log-in names the limit and when to try again", async ({ page }) => {
    const mine = await passkey();
    await authenticator(page, "internal", mine.pkcs8);
    await serve(page, mine.kid, { status: 429, headers: { "Retry-After": "45" }, contentType: "text/plain", body: "rate_limited" });
    await page.goto("/log-in");

    await signIn(page);

    await expect(page.getByRole("alert")).toHaveText(/rate limit.*Try again in 45 seconds/);
  });
});

test("a key the account didn't sign up with ends the session it opened, and stays on log-in", async ({ page }) => {
  const other = await passkey();
  await authenticator(page, "internal", other.pkcs8);
  await serve(page, (await passkey()).kid);
  await page.goto("/log-in");

  const loggedOut = page.waitForRequest(`**${api}/logout`);
  await signIn(page);
  await loggedOut;

  await expect(page.getByRole("alert")).toHaveText(passkeyReasons.notAccount);
  await expect(page).toHaveURL(/\/log-in$/);
  expect(await storedPasskey(page)).toBeNull();
});

test("with no passkey to offer, log-in says why and stays", async ({ page }) => {
  await authenticator(page, "internal");
  await serve(page, (await passkey()).kid);
  await page.goto("/log-in");

  await signIn(page);

  const alert = page.getByRole("alert");
  await expect(alert).toBeVisible();
  expect([passkeyReasons.cancelled, passkeyReasons.failed]).toContain(await alert.innerText());
  expect(await storedPasskey(page)).toBeNull();
});

test("at 375 px log-in's header keeps the full lockup", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/log-in");
  const home = page.getByRole("banner").locator(".mc-header-home");
  const lockup = (await home.locator("svg").boundingBox())!;
  expect(lockup.width).toBeGreaterThan(28);
  expect((await home.boundingBox())!.width).toBeGreaterThanOrEqual(lockup.width - 0.5);
});
