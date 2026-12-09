import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.BASE_URL ?? "http://localhost:4173";

export default defineConfig({
  // Vitest collects `*.spec.ts`, so the browser specs are `*.pw.ts`.
  testMatch: "*.pw.ts",
  forbidOnly: !!process.env.CI,
  use: { baseURL },
  projects: [
    { name: "light", use: { ...devices["Desktop Chrome"], colorScheme: "light" } },
    // Renders as light until the app has a dark theme.
    { name: "dark", use: { ...devices["Desktop Chrome"], colorScheme: "dark" } },
  ],
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: "npm run -s preview -- --port 4173 --strictPort",
        url: baseURL,
      },
});
