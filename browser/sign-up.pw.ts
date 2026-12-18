import { apiPrefix as api } from "@metacensus/library-api";
import { axe, expect, registerPasskey, test } from "./app";

let cdp: Awaited<ReturnType<typeof registerPasskey>>["cdp"];
let internal: string;

test.beforeEach(async ({ context, page }) => {
  ({ cdp, authenticatorId: internal } = await registerPasskey(context, page));
});

/**
 * A security key: it answers a cross-platform prompt, which this device's internal authenticator does not.
 * It holds a copy of this device's credential, since a key that lacks the credential a prompt asks for refuses the whole prompt.
 */
async function addSecurityKey(isUserVerified: boolean) {
  const key = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "usb",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified,
      automaticPresenceSimulation: true,
    },
  });
  const [signUpKey] = (await cdp.send("WebAuthn.getCredentials", { authenticatorId: internal })).credentials;
  await cdp.send("WebAuthn.addCredential", { authenticatorId: key.authenticatorId, credential: signUpKey });
  return key;
}

async function fill(page: import("@playwright/test").Page) {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Ada Lovelace");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Country").selectOption("GB");
}

test.describe("with one key", () => {
  test.use({ enrolled: false });

  test("signing up lands on the second-key step, which holds the account until a key on another device joins", async ({
    page,
  }) => {
    await fill(page);
    await page.getByRole("button", { name: "Register" }).click();
    await expect(page).toHaveURL(/\/second-key$/);
    await expect(page.getByRole("heading", { name: "Add a second key." })).toBeVisible();
    expect((await axe(page).analyze()).violations).toEqual([]);

    // Document loads need a session to resume.
    await page.route(`**${api}/refresh`, (route) =>
      route.fulfill({ contentType: "application/json", body: JSON.stringify({ token: "t", expiresIn: 900, refreshToken: "" }) })
    );
    await page.goto("/topics");
    await expect(page).toHaveURL(/\/second-key\?redirect=%2Ftopics$/);
  });

  test("a security key that cannot verify the person leaves the person on the step with the reason and a retry, then a security key enrols", async ({
    page,
  }) => {
    await fill(page);
    await page.getByRole("button", { name: "Register" }).click();
    await expect(page).toHaveURL(/\/second-key$/);

    const { authenticatorId } = await addSecurityKey(false);
    await page.getByRole("button", { name: "Add a key on another device" }).click();
    await expect(page.getByRole("alert").or(page.locator(".mc-status-line")).getByText(/Asked: your phone or security key/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page).toHaveURL(/\/second-key$/);
    expect((await axe(page).analyze()).violations).toEqual([]);

    await cdp.send("WebAuthn.removeVirtualAuthenticator", { authenticatorId });
    await addSecurityKey(true);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
  });
});

test("signing up goes straight from Register to the passkey prompt and reaches the dashboard", async ({
  page,
}) => {
  await fill(page);
  await expect(page.getByRole("heading", { name: "Create a passkey" })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByLabel(/password/i)).toHaveCount(0);

  await page.getByRole("button", { name: "Register" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test.describe("rejected", () => {
  test.use({ tolerated: [`${api}/signup`] });

  test("a sign-up with a taken email says so, offers log-in, keeps what was typed and the device's passkey", async ({
    page,
  }) => {
    await page.route(`**${api}/signup`, (route) =>
      route.fulfill({ status: 409, contentType: "application/json", body: "{}" })
    );
    await fill(page);
    await page.getByRole("button", { name: "Register" }).click();

    await expect(
      page.getByRole("alert").filter({ hasText: "An account with this email already exists." })
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Log in" })).toHaveAttribute("href", /\/log-in$/);
    await expect(page.getByLabel("Name")).toHaveValue("Ada Lovelace");
    await expect(page.getByLabel("Email")).toHaveValue("ada@example.com");
    expect((await axe(page).analyze()).violations).toEqual([]);

    await page.goto("/sign-up");
    await expect(page.getByText("This device already has a passkey")).toHaveCount(0);
  });

  test("a rate-limited sign-up names the limit and when to try again", async ({ page }) => {
    await page.route(`**${api}/signup`, (route) =>
      route.fulfill({ status: 429, headers: { "Retry-After": "120" }, contentType: "text/plain", body: "rate_limited" })
    );
    await fill(page);
    await page.getByRole("button", { name: "Register" }).click();

    await expect(
      page.getByRole("alert").filter({ hasText: /rate limit.*Try again in 2 minutes/ })
    ).toBeVisible();
  });
});
