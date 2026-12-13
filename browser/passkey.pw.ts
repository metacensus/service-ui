import { apiPrefix as api } from "@metacensus/library-api";
import { expect, test } from "./app";

// Chromium (light), Firefox and WebKit run this spec without a virtual authenticator, so
// a passkey either is created or the sign-up status line says why it was not.

test("signing up reaches the dashboard or states a passkey reason", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("Ada Lovelace");
  await page.getByLabel("Email").fill("ada@example.com");
  await page.getByLabel("Country").selectOption("GB");
  await page.getByLabel("Password", { exact: true }).fill("Correct-horse-9-battery");
  await page.getByLabel("Re-enter password").fill("Correct-horse-9-battery");
  await page.getByLabel("I confirm that I have read and understood the information.").check();
  await page.getByRole("button", { name: "Register" }).click();

  // The status line is a status, or an alert once the reason is an error.
  const status = page.locator("form").getByRole("status").or(page.locator("form").getByRole("alert"));
  await expect
    .poll(
      async () => {
        if (/\/dashboard$/.test(page.url())) return "dashboard";
        const said = (await status.allInnerTexts()).join(" ").trim();
        return said && said !== "Registering…" ? "reason" : `${page.url()} said "${said}"`;
      },
      { message: "sign-up reached neither the dashboard nor a stated reason", timeout: 15_000 }
    )
    .toMatch(/^(dashboard|reason)$/);
});

test("logging in with a password reaches the dashboard", async ({ page }) => {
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
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole("button", { name: "Test User" })).toBeVisible();
});
