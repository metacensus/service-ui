import { sessionHeaders } from "@/lib/apiClient";
import { ApiError, apiPrefix } from "@metacensus/library-api";
import type { PdfSource } from "@metacensus/library-ui/pdf";

/** An uploaded PDF file as the reader opens it: its bytes and their hash. */
export type PdfFile = Extract<PdfSource, { data: Uint8Array }> & {
  sha256: string;
};

/** The PDF file at `url`, or null when none is served there: a 404, or a body that is not a PDF. Any other status throws. */
export async function fetchPdfFile(url: string): Promise<PdfFile | null> {
  const headers = url.startsWith(`${apiPrefix}/`) ? await sessionHeaders() : undefined;
  const response = await fetch(url, { headers });
  if (response.status === 404) return null;
  if (!response.ok) throw new ApiError("GET", url, response.status, await response.text());
  const type = response.headers.get("content-type") ?? "";
  if (!type.toLowerCase().includes("application/pdf")) return null;
  const data = new Uint8Array(await response.arrayBuffer());
  return { data, sha256: await digest(data) };
}

async function digest(data: Uint8Array<ArrayBuffer>): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", data));
  return [...hash].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
