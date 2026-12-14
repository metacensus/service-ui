// The run's reads the API does not serve yet: each answers its not-found or
// empty state, so its page shows that state. `api-schema.ts` replaces them.

import type { DemoConfig, RunLabels, SchemaSummary } from "../types";

export class SnapshotNotFoundError extends Error {
  status: number;
  url: string;

  constructor(url: string, status: number, statusText: string) {
    super(`Snapshot file not found: ${status} ${statusText} (${url})`);
    this.name = "SnapshotNotFoundError";
    this.status = status;
    this.url = url;
  }
}

export const NO_LABELS: RunLabels = { field_labels: {}, id_labels: {}, measure_labels: {}, frame_tags: {} };

export async function fetchSchemaSummary(runId: string): Promise<SchemaSummary> {
  throw new SnapshotNotFoundError(`schema_summary.json of ${runId}`, 404, "Not Found");
}

export async function fetchDemoConfig(_runId: string): Promise<DemoConfig | null> {
  return null;
}
