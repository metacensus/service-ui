import { passkeyReasons } from "../src/lib/passkey";
import { axe, expect, test } from "./app";

// The signed-in session here holds no passkey, so it can't sign.
test.use({ signedIn: true });

test("a signing button on a device without the key stays focusable, says why, and passes axe", async ({ page }) => {
  await page.goto("/topics");
  await page.getByRole("button", { name: "Create topic" }).click();

  const submit = page.getByRole("dialog").getByRole("button", { name: "Create topic" });
  await expect(submit).toHaveAttribute("aria-disabled", "true");
  await expect(submit).not.toHaveAttribute("disabled");
  await expect(submit).toHaveAccessibleDescription(new RegExp(passkeyReasons.unset));

  await page.getByLabel("Question").focus();
  await page.keyboard.press("Tab");
  await expect(submit).toBeFocused();
  await expect(page.getByRole("button", { name: "No key on this device" })).toHaveCSS(
    "box-shadow",
    /rgb\(.*\) 0px 0px 0px 2px/
  );

  await page.getByLabel("Name").fill("Sleep");
  await page.getByLabel("Description").fill("How sleep shapes memory.");
  await page.getByLabel("Question").fill("Does sleep help memory?");
  const writes: string[] = [];
  page.on("request", (request) => request.method() === "POST" && writes.push(request.url()));
  await submit.click({ force: true });
  await expect(page.getByRole("status").filter({ hasText: "Signing" })).toHaveCount(0);
  expect(writes).toEqual([]);
  expect((await axe(page).analyze()).violations).toEqual([]);
});
