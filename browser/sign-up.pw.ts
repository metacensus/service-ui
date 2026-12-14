import { apiPrefix as api } from "@metacensus/library-api";
import { axe, expect, test } from "./app";

test.beforeEach(async ({ context, page }) => {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
});

async function fill(page: import("@playwright/test").Page) {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Ada Lovelace");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Country").selectOption("GB");
  await page.getByLabel("Password", { exact: true }).fill("Correct-horse-9-battery");
  await page.getByLabel("Re-enter password").fill("Correct-horse-9-battery");
}

test("signing up needs the tick, shows one warning, and reaches the dashboard", async ({
  page,
}) => {
  await fill(page);
  const register = page.getByRole("button", { name: "Register" });
  const tick = page.getByLabel("I confirm that I have read and understood the information.");
  await expect(tick).toBeEnabled();
  await expect(register).toBeDisabled();
  await expect(page.getByRole("note")).toHaveCount(1);
  await expect(tick).toHaveAccessibleDescription(/I am responsible for keeping my passkey safe/);
  await tick.check();
  await expect(register).toBeEnabled();

  await register.click();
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
    await page.getByLabel("I confirm that I have read and understood the information.").check();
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
    await page.getByLabel("I confirm that I have read and understood the information.").check();
    await page.getByRole("button", { name: "Register" }).click();

    await expect(
      page.getByRole("alert").filter({ hasText: /rate limit.*Try again in 2 minutes/ })
    ).toBeVisible();
  });
});
