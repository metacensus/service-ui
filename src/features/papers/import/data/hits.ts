import { apiClient } from "@/lib/apiClient";
import {
  ApiError,
  type Client,
  type Hit,
  type Publication,
} from "@metacensus/library-api";
import { queryOptions } from "@tanstack/react-query";
import { formatDateTime } from "@/lib/date";
import { identifierOf, resolveError } from "../../model/publication";

/** A hit with the publication it found; the contract leaves it optional. */
export type HitRow = Hit & { publication: Publication };

/** A hit's key: the identifier its work is resolved by. */
export const hitKey = (hit: HitRow): string => {
  const identifier = identifierOf(hit.publication);
  return identifier ? `${identifier.scheme} ${identifier.value}` : "";
};

/** What a search found: its hits with a publication, and when PubMed was searched, when the answer says. */
export type Hits = { rows: HitRow[]; searched?: string };

/** What PubMed finds for a term, each hit marked with the topic's paper when it holds one. */
export const hitsQuery = (topicId: string, term: string) =>
  queryOptions({
    queryKey: ["hits", topicId, term],
    queryFn: async (): Promise<Hits> => {
      const { items, searched } = await apiClient.unsigned.listHits({ topicId, term });
      return {
        rows: items.filter((hit): hit is HitRow => hit.publication !== undefined),
        searched,
      };
    },
    enabled: term !== "",
    staleTime: Infinity,
  });

/** The done search's status line: its hit count, how many the topic holds, and when PubMed was searched when known. */
export const hitsSummary = (hits: number, inTopic: number, searched?: string): string =>
  `${hits} ${hits === 1 ? "hit" : "hits"}${inTopic ? `, ${inTopic} already in the topic` : ""}.${searched ? ` PubMed searched ${formatDateTime(searched)}.` : ""}`;

export type Outcome = "added" | "already";

type Writes = Pick<Client, "createPaper" | "unsigned">;

/** The hit's publication: the stored one, else the one its identifier resolves to. */
async function publicationOf(hit: HitRow, client: Writes): Promise<string> {
  if (hit.publication.id) return hit.publication.id;
  try {
    const identifier = identifierOf(hit.publication);
    return (await client.unsigned.createPublication({ identifier })).id;
  } catch (error) {
    const reason = resolveError(error);
    throw reason ? new Error(reason) : error;
  }
}

/**
 * The topic takes up one hit: its publication resolved first when the hit has
 * none, then the paper, one signed write. A 409 on the paper means the topic
 * already holds it.
 */
export async function importHit(
  topicId: string,
  hit: HitRow,
  client: Writes = apiClient,
): Promise<Outcome> {
  const publicationId = await publicationOf(hit, client);
  try {
    await client.createPaper({ topicId, content: { topicId, publicationId } });
    return "added";
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) return "already";
    throw error;
  }
}
