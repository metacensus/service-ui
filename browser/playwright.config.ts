import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.HARNESS_PORT ?? 4173);
const baseURL = process.env.BASE_URL ?? `http://localhost:${port}`;

export default defineConfig({
  // Vitest collects `*.spec.ts`, so the browser specs are `*.pw.ts`.
  testMatch: "*.pw.ts",
  use: { baseURL },
  projects: [
    { name: "light", use: { ...devices["Desktop Chrome"], colorScheme: "light" } },
    { name: "dark", use: { ...devices["Desktop Chrome"], colorScheme: "dark" } },
  ],
  // A BASE_URL runs the specs against a server already up.
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: `npm run -s preview -- --port ${port} --strictPort`,
        url: baseURL,
      },
});
