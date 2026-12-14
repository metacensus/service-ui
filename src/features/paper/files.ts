import { signedWriteError } from "@/components/shared/SignedWrite";
import { apiClient, is4xx } from "@/lib/apiClient";
import { LOGIN_PATH } from "@/lib/session";
import {
  ApiError,
  type Identifier,
  Identifier_Scheme,
  PublicationVersion_Stage as Stage,
  type PublicationVersion,
} from "@metacensus/library-api";
import type { PdfSource } from "@metacensus/library-ui/pdf";
import { queryOptions } from "@tanstack/react-query";

export const versionsQuery = (publicationId: string) =>
  queryOptions({
    queryKey: ["publication-versions", publicationId],
    queryFn: () => apiClient.unsigned.listPublicationVersions({ publicationId }),
  });

/** As the client answers a file; library-api's entry does not export its name, `PublicationFileRecord`. */
export type FileRecord = Awaited<ReturnType<typeof apiClient.listPublicationFiles>>[number];

export const filesQuery = (publicationId: string) =>
  queryOptions({
    queryKey: ["publication-files", publicationId],
    queryFn: () => apiClient.listPublicationFiles({ publicationId }),
    // As the app's default, and a 501, the route not yet served, is not retried either.
    retry: (count, error) => !is4xx(error) && !isUnserved(error) && count < 2,
  });

/** The file routes answer 501 until the API stores files. */
export const isUnserved = (error: unknown): boolean =>
  error instanceof ApiError && error.status === 501;

/** Each stage as NISO's Journal Article Versions names it. */
export const stageLabels: Record<Exclude<Stage, Stage.Unspecified>, string> = {
  [Stage.AuthorsOriginal]: "Author's original",
  [Stage.SubmittedManuscriptUnderReview]: "Submitted manuscript under review",
  [Stage.AcceptedManuscript]: "Accepted manuscript",
  [Stage.Proof]: "Proof",
  [Stage.VersionOfRecord]: "Version of record",
  [Stage.CorrectedVersionOfRecord]: "Corrected version of record",
  [Stage.EnhancedVersionOfRecord]: "Enhanced version of record",
};

export const stageLabel = (stage: Stage): string =>
  stage === Stage.Unspecified ? "Unknown stage" : stageLabels[stage];

const schemeLabels: Record<Identifier_Scheme, string> = {
  [Identifier_Scheme.Unspecified]: "",
  [Identifier_Scheme.Doi]: "DOI",
  [Identifier_Scheme.Pmid]: "PMID",
  [Identifier_Scheme.Pmcid]: "PMCID",
  [Identifier_Scheme.Arxiv]: "arXiv",
  [Identifier_Scheme.Isbn]: "ISBN",
  [Identifier_Scheme.Handle]: "Handle",
};

export const identifierLabel = ({ scheme, value }: Identifier): string =>
  [schemeLabels[scheme], value].filter(Boolean).join(" ");

/** A version as one line: its stage, then its date when it has one. */
export const versionLabel = ({ stage, published }: PublicationVersion): string =>
  [stageLabel(stage), published].filter(Boolean).join(" · ");

/**
 * The reader's source for a file, fetched with the session's token, refreshed
 * first if it has expired. A session that can't be resumed goes to log in, as
 * the API transport's does.
 */
export const fileSource = (publicationId: string, publicationFileId: string, sha256: string) =>
  ({
    url: apiClient.getPublicationFile({ publicationId, publicationFileId }),
    sha256,
    headers: async () => {
      if (!(await apiClient.resume())) window.location.assign(LOGIN_PATH);
      return { Authorization: `Bearer ${apiClient.token}` };
    },
  }) satisfies PdfSource;

/** The contract's cap on a file's bytes. */
export const maxBytes = 32 * 1024 * 1024;

const hex = (digest: ArrayBuffer) =>
  Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");

export const sha256Hex = async (bytes: Uint8Array<ArrayBuffer>) =>
  hex(await crypto.subtle.digest("SHA-256", bytes));

/** Either a version the publication holds, or one to find or create by stage and date. */
export type VersionChoice = { id: string } | { stage: Stage; published: string };

/** Names the version, then signs and posts the file as a copy of it. */
export async function uploadFile(publicationId: string, version: VersionChoice, file: Blob) {
  const publicationVersionId =
    "id" in version
      ? version.id
      : (
          await apiClient.unsigned.createPublicationVersion({
            publicationId,
            identifiers: [],
            ...version,
          })
        ).id;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sha256 = await sha256Hex(bytes);
  return apiClient.createPublicationFile({
    publicationVersionId,
    content: { publicationVersionId, sha256 },
    bytes,
  });
}

export function uploadError(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.status) {
      case 400:
        return "The file was refused: it is not a PDF, or its bytes changed on the way.";
      case 404:
        // Naming a new version posts to the publication; the file posts to the version.
        return error.url.endsWith("/version")
          ? "This publication is no longer there."
          : "That version is no longer there. Pick another.";
      case 413:
        return "The file is larger than 32 MiB.";
      case 501:
        return "Uploading files is not available yet.";
    }
  }
  return `The file was not uploaded: ${signedWriteError(error)}`;
}
