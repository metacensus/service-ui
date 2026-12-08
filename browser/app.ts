import AxeBuilder from "@axe-core/playwright";
import { expect, test as base, type Page } from "@playwright/test";

const api = "/metacensus/api/v1";
const json = (body: unknown) => ({
  contentType: "application/json",
  body: JSON.stringify(body),
});

/**
 * The API's test doubles, with no records behind them. Only the log-in spec
 * uses them today; the rest are what later specs signed in will need.
 */
export async function stubApi(
  page: Page,
  origin: string,
  { signedIn = false }: { signedIn?: boolean } = {}
) {
  // Every origin but the app's own is refused. Routes registered later run
  // first, so this is the fallback for what the doubles below leave alone.
  await page.route("**/*", (route) =>
    new URL(route.request().url()).origin === origin
      ? route.continue()
      : route.abort()
  );
  const respond = (path: string, status: number, body: unknown) =>
    page.route(`${origin}${api}${path}`, (route) =>
      route.fulfill({ status, ...json(body) })
    );
  const session = { token: "t", expiresIn: 900, refreshToken: "" };
  await respond("/refresh", signedIn ? 200 : 401, signedIn ? session : {});
  await respond("/self", 200, {
    id: "u1",
    recorded: "2026-01-01T00:00:00Z",
    content: { name: "Test User", email: "test@example.com", country: "US" },
  });
  await respond("/topic", 200, { items: [] });
  await respond("/user", 200, { items: [] });
  await respond("/logout", 200, {});
  await respond("/signup", 200, session);
}

/** `test`, with the doubles in place and a console error failing the test. */
export const test = base.extend<{ app: void }>({
  app: [
    async ({ page, baseURL }, use) => {
      const errors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(message.text());
      });
      page.on("pageerror", (error) => errors.push(error.message));
      await stubApi(page, new URL(baseURL!).origin);
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/** The page's axe violations, against WCAG 2.0 to 2.2 A and AA. */
export const axe = (page: Page) =>
  new AxeBuilder({ page }).withTags([
    "wcag2a",
    "wcag2aa",
    "wcag21a",
    "wcag21aa",
    "wcag22aa",
  ]);
