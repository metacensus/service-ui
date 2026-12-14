// The run's reads the API does not serve yet: each answers its not-found or
// empty state, so its page shows that state. `api-units.ts` replaces them.

import type { DemoConfig, ReviewUnits, RunLabels } from "../types";

export const NO_LABELS: RunLabels = { field_labels: {}, id_labels: {}, measure_labels: {}, frame_tags: {} };

export async function fetchReviewUnits(_runId: string): Promise<ReviewUnits> {
  return { total_units: 0, total_items: 0, tier_counts: {}, units: [] };
}

export async function fetchDemoConfig(_runId: string): Promise<DemoConfig | null> {
  return null;
}
