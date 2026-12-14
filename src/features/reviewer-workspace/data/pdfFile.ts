import { pdfAssetsBase } from "@/features/pdf-reader";

/** pdf.js's page box in user space, `[x0, y0, x1, y1]`, and its rotation. */
export type PdfPageGeometry = { view: number[]; rotate: number };

/** An uploaded PDF file as the reader opens it: its bytes, their hash, and
 *  each page's geometry, which turns the export's page fractions into quads. */
export type PdfFile = {
  data: Uint8Array;
  sha256: string;
  pages: PdfPageGeometry[];
};

/** The PDF file at `url`, or null when the export serves none there. */
export async function fetchPdfFile(url: string): Promise<PdfFile | null> {
  const response = await fetch(url);
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.toLowerCase().includes("application/pdf"))
    return null;
  const data = new Uint8Array(await response.arrayBuffer());
  const [sha256, pages] = await Promise.all([digest(data), geometry(data)]);
  return { data, sha256, pages };
}

async function digest(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function geometry(data: Uint8Array): Promise<PdfPageGeometry[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = `${pdfAssetsBase}pdf.worker.min.mjs`;
  // pdf.js takes ownership of the buffer it is given, so it gets a copy.
  const task = pdfjs.getDocument({ data: data.slice() });
  try {
    const document = await task.promise;
    const pages = [];
    for (let i = 1; i <= document.numPages; i++) {
      const { view, rotate } = await document.getPage(i);
      pages.push({ view: [...view], rotate });
    }
    return pages;
  } finally {
    void task.destroy();
  }
}
