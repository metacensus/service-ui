// The run's reads the API does not serve yet: each answers its empty state,
// so its page shows that state.

import type { DemoConfig, RunLabels } from "../types";

export const NO_LABELS: RunLabels = { field_labels: {}, id_labels: {}, measure_labels: {}, frame_tags: {} };

export async function fetchDemoConfig(_runId: string): Promise<DemoConfig | null> {
  return null;
}
