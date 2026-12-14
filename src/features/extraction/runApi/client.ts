// The read calls of library-api#312's `UnsignedClient` for the run routes, as its
// generated `ts/src/client.ts` writes them, over the app's session token, without the app's 401 refresh-and-retry that the generated client has. Deleted with
// `./run.ts` when the app pins the release that holds them.
import { ApiError, apiPrefix } from "@metacensus/library-api";
import { apiClient } from "@/lib/apiClient";
import type {
  ResultList,
  ResultListRequest,
  Result,
  ReviewSet,
  ReviewSetList,
  ReviewSetListRequest,
  Run,
  RunList,
  RunListRequest,
} from "./run";

const param = (v: string) => encodeURIComponent(v);

/** The run routes' reads, which `RunResults` takes so a test can stand a fake in. */
export interface RunReader {
  listRuns(req: RunListRequest): Promise<Run[]>;
  listResults(
    req: Omit<ResultListRequest, "paperId"> & Partial<Pick<ResultListRequest, "paperId">>,
  ): Promise<Result[]>;
  listReviewSets(req: ReviewSetListRequest): Promise<ReviewSet[]>;
}

/** The run routes, with the session's current token. */
export const runClient: RunReader = {
  listRuns: (req) => call<RunList>(`/topic/${param(req.topicId)}/run`).then((r) => r.items),
  listResults: (req) =>
    call<ResultList>(
      `/topic/${param(req.topicId)}/run/${param(req.runId)}/result` +
        (req.paperId ? `?paperId=${param(req.paperId)}` : ""),
    ).then((r) => r.items),
  listReviewSets: (req) =>
    call<ReviewSetList>(`/topic/${param(req.topicId)}/run/${param(req.runId)}/review-set`).then(
      (r) => r.items,
    ),
};

const call = async <T>(path: string): Promise<T> => {
  const url = apiPrefix + path;
  const token = apiClient.token;
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const body = await res.text();
  if (!res.ok) throw new ApiError("GET", url, res.status, body);
  return JSON.parse(body) as T;
};
