import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:net";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { checkWrites } from "./signed-writes.mjs";

async function pickPort() {
  await using server = createServer();
  await once(server.listen(0, "localhost"), "listening");
  return server.address().port;
}

await build({ logLevel: "warn" });
const port = await pickPort();
const origin = new URL(`http://localhost:${port}`);
const project = `ui-e2e-${randomUUID()}`;
const env = { ...process.env, SPA_ORIGIN: origin.origin, E2E_PASSWORD: randomUUID() };

function compose(...args) {
  return execFileSync("docker", ["compose", "-p", project, "-f", "browser/compose.yaml", ...args], {
    env, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"],
  }).trim();
}

await using cleanup = new AsyncDisposableStack();
cleanup.defer(() => compose("down", "--volumes"));
compose("up", "--wait", "--wait-timeout", "90");
const api = `http://${compose("port", "api", "3001")}`;
const server = await preview({
  preview: {
    host: origin.hostname,
    port,
    strictPort: true,
    open: false,
    proxy: { "/metacensus": { target: api, changeOrigin: true } },
  },
});
cleanup.defer(() => server.close());

await using browser = await chromium.launch();
await checkWrites(browser, origin, api);
