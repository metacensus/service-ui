import { ApiError } from "@metacensus/library-api";

/** The API's failure for `method url`: `status` over a body of `{ error, code }`. */
export const codedFailure = (method: string, url: string, status: number, code: string, error = "") =>
  new ApiError(method, url, status, JSON.stringify({ error, code }));
