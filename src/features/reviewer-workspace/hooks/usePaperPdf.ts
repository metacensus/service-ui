"use client";

import { useQuery } from "@tanstack/react-query";
import { filesQuery } from "@/features/paper";
import { apiClient } from "@/lib/apiClient";
import type { PaperMeta } from "../types";

/**
 * The URL of the paper's PDF: the file its run read, or else the file its
 * publication holds that has the run's input sha256, or else the first file
 * not removed, listed only once the paper's evidence is open. `undefined`
 * while the paper or the list is pending, and "" where there is none.
 */
export function usePaperPdf(
  paper: Pick<PaperMeta, "pdf" | "publication_id" | "input_sha256"> | undefined
): string | undefined {
  const publicationId = paper && !paper.pdf ? paper.publication_id : undefined;
  const files = useQuery({
    ...filesQuery(publicationId ?? ""),
    enabled: !!publicationId,
    staleTime: Infinity,
  });
  if (!paper) return undefined;
  if (!publicationId) return paper.pdf;
  if (files.isPending) return undefined;
  const live = files.data?.filter((f) => !f.removal) ?? [];
  const file = live.find((f) => paper.input_sha256 && f.sha256 === paper.input_sha256) ?? live[0];
  return file ? apiClient.getPublicationFile({ publicationId, publicationFileId: file.id }) : "";
}
