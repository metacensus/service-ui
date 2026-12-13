import { defineConfig, devices } from "@playwright/test";

const port = 4173;
const baseURL = process.env.BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  // Vitest collects `*.spec.ts`, so the browser specs are `*.pw.ts`.
  testMatch: "*.pw.ts",
  forbidOnly: !!process.env.CI,
  use: { baseURL },
  projects: [
    // Chromium alone has the virtual authenticator `sign-up.pw.ts` drives.
    {
      name: "light",
      testIgnore: "passkey.pw.ts",
      use: { ...devices["Desktop Chrome"], colorScheme: "light" },
    },
    // Renders as light until the app has a dark theme.
    {
      name: "dark",
      testIgnore: "passkey.pw.ts",
      use: { ...devices["Desktop Chrome"], colorScheme: "dark" },
    },
    // The passkey spec runs in all three engines, with no authenticator of its own.
    { name: "firefox", testMatch: "passkey.pw.ts", use: devices["Desktop Firefox"] },
    { name: "webkit", testMatch: "passkey.pw.ts", use: devices["Desktop Safari"] },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npm run -s preview -- --port ${port} --strictPort`,
        url: baseURL,
      },
});
