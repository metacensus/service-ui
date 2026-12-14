"use client";

import { useQuery } from "@tanstack/react-query";
import { apiClient, is4xx } from "@/lib/apiClient";
import type { PaperMeta } from "../types";

type PaperPdf = Pick<PaperMeta, "pdf" | "pdf_available">;

/**
 * The paper's PDF: the file its run read, or else the first file its
 * publication holds, listed only once the paper's evidence is open. While
 * the list is pending `pdf_available` is unset; an empty list leaves it false.
 */
export function usePaperPdf(paper: Pick<PaperMeta, "pdf" | "pdf_available" | "publication_id"> | undefined): PaperPdf & {
  pending: boolean;
} {
  const publicationId = paper && !paper.pdf ? paper.publication_id : undefined;
  const files = useQuery({
    queryKey: ["publication-files", publicationId ?? ""],
    queryFn: () => apiClient.listPublicationFiles({ publicationId: publicationId ?? "" }),
    enabled: !!publicationId,
    staleTime: Infinity,
    retry: (count, error) => !is4xx(error) && count < 2,
  });
  if (!paper) return { pdf: "", pdf_available: undefined, pending: true };
  if (!publicationId) return { pdf: paper.pdf, pdf_available: paper.pdf_available, pending: false };
  if (files.isPending) return { pdf: "", pdf_available: undefined, pending: true };
  const file = files.data?.find((f) => !f.removal);
  return file
    ? { pdf: apiClient.getPublicationFile({ publicationId, publicationFileId: file.id }), pdf_available: true, pending: false }
    : { pdf: "", pdf_available: false, pending: false };
}
