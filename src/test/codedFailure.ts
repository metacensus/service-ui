import { ApiError } from "@metacensus/library-api";

/** The API's failure for `method url`: `status` over a body of `{ error, code }`, or over an empty body without a `code`. */
export const codedFailure = (method: string, url: string, status: number, code?: string, error = "") =>
  new ApiError(method, url, status, code ? JSON.stringify({ error, code }) : "");
