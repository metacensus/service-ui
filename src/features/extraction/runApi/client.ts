// library-api#312's UnsignedClient run reads, without the generated client's 401 refresh-and-retry.
// Deleted with ./run.ts at repin.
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

/** The run routes' reads. */
export interface RunReader {
  listRuns(req: RunListRequest): Promise<Run[]>;
  listResults(
    req: Omit<ResultListRequest, "paperId"> & Partial<Pick<ResultListRequest, "paperId">>,
  ): Promise<Result[]>;
  listReviewSets(req: ReviewSetListRequest): Promise<ReviewSet[]>;
}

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
