import type { PdfSource } from "@metacensus/library-ui/pdf";

/** An uploaded PDF file as the reader opens it: its bytes and their hash. */
export type PdfFile = Extract<PdfSource, { data: Uint8Array }> & {
  sha256: string;
};

/** The PDF file at `url`, or null when the export serves none there. */
export async function fetchPdfFile(url: string): Promise<PdfFile | null> {
  const response = await fetch(url);
  const type = response.headers.get("content-type") ?? "";
  if (!response.ok || !type.toLowerCase().includes("application/pdf"))
    return null;
  const data = new Uint8Array(await response.arrayBuffer());
  return { data, sha256: await digest(data) };
}

async function digest(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
