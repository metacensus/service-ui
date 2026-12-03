import { getDocument, GlobalWorkerOptions, version } from "pdfjs-dist";

// vite.config.ts serves the installed pdfjs-dist's worker and image decoders here.
const assets = `/assets/pdfjs-${version}`;
GlobalWorkerOptions.workerSrc = `${assets}/pdf.worker.min.mjs`;

// Open documents through here, never with getDocument directly.
export function openPdf(url: string) {
  return getDocument({ url, wasmUrl: `${assets}/wasm/` });
}
