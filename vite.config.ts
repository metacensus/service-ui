import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin } from "vite";

// pdf.js fetches its worker and image decoders at run time. This serves the
// installed pdfjs-dist's copies in dev and emits them in a build, under a path
// named for its version, since pdf.js refuses a worker of another version.
function pdfjsAssets(): Plugin {
  const manifest = createRequire(import.meta.url).resolve(
    "pdfjs-dist/package.json"
  );
  const dist = path.dirname(manifest);
  const dir = `assets/pdfjs-${JSON.parse(readFileSync(manifest, "utf8")).version}`;
  const files = new Map([
    ["pdf.worker.min.mjs", path.join(dist, "build/pdf.worker.min.mjs")],
    ...readdirSync(path.join(dist, "wasm")).map(
      (name) => [`wasm/${name}`, path.join(dist, "wasm", name)] as const
    ),
  ]);
  return {
    name: "pdfjs-assets",
    configureServer(server) {
      server.middlewares.use(`/${dir}`, (req, res, next) => {
        const file = files.get(req.url?.split("?")[0].slice(1) ?? "");
        if (!file) return next();
        res.setHeader(
          "Content-Type",
          file.endsWith(".wasm") ? "application/wasm" : "text/javascript"
        );
        res.end(readFileSync(file));
      });
    },
    generateBundle() {
      for (const [name, file] of files)
        this.emitFile({
          type: "asset",
          fileName: `${dir}/${name}`,
          source: readFileSync(file),
        });
    },
  };
}

export default defineConfig(({ mode }) => {
  // Dev-server-only vars (no VITE_ prefix → not exposed to the client bundle).
  // The dev server stands in for the consumer's reverse proxy, putting the API
  // on the SPA's origin so relative paths work in dev
  // exactly as they do behind a reverse proxy.
  const env = loadEnv(mode, process.cwd(), "");
  const apiProxyTarget = env.API_PROXY_TARGET || "http://localhost:3001";

  return {
    plugins: [react(), tailwindcss(), pdfjsAssets()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
      // Force a single React instance. The PDF viewer stack is lazy-loaded, and
      // without deduping Vite can resolve a second copy of React for it,
      // producing the "Should have a queue. This is likely a bug in React" crash.
      dedupe: ["react", "react-dom"],
    },
    server: {
      proxy: {
        "/metacensus": {
          target: apiProxyTarget,
          changeOrigin: true,
        },
      },
    },
    optimizeDeps: {
      // Pre-bundle the lazy-loaded PDF library in the initial pass so
      // navigating to the extraction page doesn't trigger a mid-session
      // re-optimization + reload.
      include: ["pdfjs-dist"],
    },
  };
});
