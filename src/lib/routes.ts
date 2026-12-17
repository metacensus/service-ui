import { apiPrefix } from "@metacensus/library-api";

// Single backend URL surface. Every backend call the UI makes goes through
// `/metacensus/api/v1/*` as a relative path; the reverse proxy in front of the
// SPA is what routes that prefix to whichever API backs the environment. This
// image never proxies to an API itself, which is what lets one build run
// everywhere.
//
// Paths the generated Client doesn't serve yet; each leaves when
// metacensus/library-api declares its route.

export const routes = {
  api: {
    // Topics
    workingSet: (topicId: string, runId: string) =>
      `${apiPrefix}/topic/${topicId}/runs/${runId}/working-set`,
    workingSetMembership: (topicId: string, runId: string) =>
      `${apiPrefix}/topic/${topicId}/runs/${runId}/working-set/membership`,

    // Explore
    exploreQuery: apiPrefix + "/explore/query",
  },

  // Pages the router gates on.
  app: {
    dashboard: "/dashboard",
    secondKey: "/second-key",
    device: "/device",
    approveDevice: "/device/approve",
  },

  // The demo's own authored data, served beside the API but outside its contract.
  demo: {
    labels: (runId: string) => `/metacensus/demo/labels/${runId}.json`,
  },
};
