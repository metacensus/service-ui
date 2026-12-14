import { useQuery, type QueryObserverResult } from "@tanstack/react-query";
import { is4xx, isUnserved } from "@/lib/apiClient";
import { fetchPdfFile, type PdfFile } from "../data/pdfFile";

/** The PDF at `url`, as one query every page reading it shares: it is downloaded once. */
export const pdfFileQuery = (url: string) => ({
  queryKey: ["pdf-file", url],
  queryFn: () => fetchPdfFile(url),
  staleTime: Infinity,
  retry: (count: number, error: Error) => !is4xx(error) && !isUnserved(error) && count < 2,
});

/** A PDF's state: its file, still `loading`, `missing` where none is served, or `failed` to load. */
export type PdfFileState = PdfFile | "loading" | "missing" | "failed";

export const pdfFileState = (result: QueryObserverResult<PdfFile | null>): PdfFileState =>
  result.isPending ? "loading" : result.isError ? "failed" : (result.data ?? "missing");

/** The state of the PDF at `url`: `loading` while `url` is undefined, the caller still finding it, and `missing` for "", where it knows there is none. */
export function usePdfFile(url: string | undefined): PdfFileState {
  const state = pdfFileState(useQuery({ ...pdfFileQuery(url ?? ""), enabled: !!url }));
  return url === "" ? "missing" : state;
}
