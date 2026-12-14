import { apiClient } from "@/lib/apiClient";
import {
  ApiError,
  type Client,
  type Hit,
  type Publication,
} from "@metacensus/library-api";
import { queryOptions } from "@tanstack/react-query";

/** A hit with the publication it found; the contract leaves it optional. */
export type HitRow = Hit & { publication: Publication };

/** A hit's key: the work's PMID, else its DOI. */
export const hitKey = (hit: HitRow): string =>
  hit.publication.pmid || hit.publication.doi;

/** What PubMed finds for a term, each hit marked with the topic's paper when it holds one. */
export const hitsQuery = (topicId: string, term: string) =>
  queryOptions({
    queryKey: ["hits", topicId, term],
    queryFn: async (): Promise<HitRow[]> => {
      const hits = await apiClient.unsigned.listHits({ topicId, term });
      return hits.filter((hit): hit is HitRow => hit.publication !== undefined);
    },
    enabled: term !== "",
    staleTime: Infinity,
  });

export type Outcome = "added" | "already";

type Writes = Pick<Client, "createPaper" | "unsigned">;

/**
 * The topic takes up one hit: its publication stored first when the hit has
 * none, then the paper, one signed write. A 409 on the paper means the topic
 * already holds it.
 */
export async function importHit(
  topicId: string,
  hit: HitRow,
  client: Writes = apiClient,
): Promise<Outcome> {
  try {
    const { id, doi, pmid } = hit.publication;
    const publicationId =
      id || (await client.unsigned.createPublication({ doi, pmid })).id;
    await client.createPaper({ topicId, content: { topicId, publicationId } });
    return "added";
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return "already";
    throw error;
  }
}
