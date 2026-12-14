// Export-backed tests read the real run from a local demo at DEMO_BASE_URL
// (default http://localhost:5173), over the same paths the app requests. They
// skip when the demo is unreachable and fail when a reachable demo lacks a file.

import type { Row } from "../types";

/** The run whose numbers the export-backed tests pin. */
export const EXPORT_RUN = "dpyd_full43_20260921_highlights";

const demoBase = (process.env.DEMO_BASE_URL ?? "http://localhost:5173").replace(/\/+$/, "");
// Throws here on a malformed DEMO_BASE_URL, which fetch would report as unreachable.
new URL(demoBase);

/** fetch against the demo: relative URLs resolve against it, as the browser's do. */
export const demoFetch: typeof fetch = (url, init) => fetch(`${demoBase}${String(url)}`, init);

/** False only when nothing answers at DEMO_BASE_URL (network error or timeout). */
export async function demoReachable(): Promise<boolean> {
  try {
    await demoFetch("/", { signal: AbortSignal.timeout(3000) });
    return true;
  } catch (error) {
    if (error instanceof TypeError || (error as Error).name === "TimeoutError") return false;
    throw error;
  }
}

/** The JSON the demo serves at `path`; throws on anything else, such as a dev server's HTML fallback. */
export async function demoJson<T>(path: string): Promise<T> {
  const response = await demoFetch(path);
  if (!response.ok || !response.headers.get("content-type")?.includes("json")) {
    throw new Error(`${demoBase}${path}: ${response.status} ${response.headers.get("content-type")}`);
  }
  return (await response.json()) as T;
}

/** A file of the run's export, such as `manifest.json` or `rows/<paper>.json`. */
export const exportJson = <T>(file: string) =>
  demoJson<T>(`/reviewer-snapshots/dpyd/${encodeURIComponent(EXPORT_RUN)}/${file}`);

/** The Data table's index the reviewer-seed step derives from the export. */
export const schemaIndexUrl = (runId: string) => `/reviewer-snapshots/index/${encodeURIComponent(runId)}/schema-index.json`;

type EvidenceStore = { sources: unknown[]; reasoning: unknown[]; derivation: unknown[] };

const at = (entries: unknown[], ref: unknown, where: string) => {
  if (!Number.isInteger(ref) || (ref as number) < 0 || (ref as number) >= entries.length)
    throw new Error(`${where}: bad ref ${JSON.stringify(ref)}`);
  return entries[ref as number];
};

/** The export's integer evidence references, expanded into the row shape. */
function expandRows(rows: Row[], evidence: EvidenceStore, paperId: string): Row[] {
  for (const row of rows)
    for (const pv of Object.values(row.provenance ?? {})) {
      const expand = (refs: unknown) => (refs as unknown[]).map((ref) => at(evidence.sources, ref, paperId));
      if (pv.sources) pv.sources = expand(pv.sources) as typeof pv.sources;
      for (const component of pv.source_components ?? [])
        if (component.sources) component.sources = expand(component.sources) as typeof component.sources;
      for (const key of ["reasoning", "derivation"] as const)
        if (pv[key] !== undefined) pv[key] = at(evidence[key], pv[key], paperId) as string;
    }
  return rows;
}

/** One paper's rows, evidence refs expanded. */
export async function loadExportRows(paperId: string): Promise<Row[]> {
  const rows = await exportJson<Row[]>(`rows/${paperId}.json`);
  const evidence = await exportJson<EvidenceStore>(`evidence/${paperId}.json`);
  return expandRows(rows, evidence, paperId);
}
