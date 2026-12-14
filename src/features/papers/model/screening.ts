import { signedWriteError } from "@/components/shared/SignedWrite";
import { ApiError, type PropRecord, Prop_Type, Vote_Position, type VoteRecord } from "@metacensus/library-api";

/** The screening props, in the order a paper passes them. */
export const SCREENINGS = [
  {
    type: Prop_Type.PaperScreen,
    label: "Title and abstract",
    stage: "Screening",
    motion: (title: string) => `"${title}" meets the topic's criteria on its title and abstract.`,
  },
  {
    type: Prop_Type.PaperEligible,
    label: "Full text",
    stage: "Eligibility",
    motion: (title: string) => `"${title}" meets the topic's eligibility criteria on its full text.`,
  },
] as const;

export type ScreeningType = (typeof SCREENINGS)[number]["type"];

export const screeningOf = (type: Prop_Type) => SCREENINGS.find((screening) => screening.type === type);

/** Where a paper stands before any screening is proposed. */
const GATHERED = "Abstracts Gathered";

export const stageOf = (props: readonly PropRecord[]): string =>
  [...SCREENINGS].reverse().find(({ type }) => props.some((prop) => prop.type === type))?.stage ?? GATHERED;

/** A paper's latest screening prop, by when it was recorded, the later listed of a tie, or none. */
export const latestScreening = (props: readonly PropRecord[]): PropRecord | undefined =>
  props
    .filter((prop) => screeningOf(prop.type))
    .reduce<PropRecord | undefined>(
      (latest, prop) => (!latest || (prop.recorded ?? "") >= (latest.recorded ?? "") ? prop : latest),
      undefined
    );

/** What a screening prop proposes, "Full text proposed", or that none is. */
export const proposalLine = (prop: PropRecord | undefined): string => {
  const screening = prop && screeningOf(prop.type);
  return screening ? `${screening.label} proposed` : "No screening proposed";
};

/**
 * Props by the paper their subject names. The server stores a subject
 * unchecked, so a reader looks a paper up by its own id, and a subject naming
 * any other paper reaches nothing.
 */
export const byPaper = (props: readonly PropRecord[]): Map<string, PropRecord[]> => {
  const papers = new Map<string, PropRecord[]>();
  for (const prop of props) {
    const paperId = prop.subject?.paperId;
    if (paperId) papers.set(paperId, [...(papers.get(paperId) ?? []), prop]);
  }
  return papers;
};

/** A prop's votes, each position taken counted: "2 for · 1 abstain", or "no votes". */
export const tallyLine = (votes: readonly VoteRecord[], propId: string): string => {
  const of = votes.filter((vote) => vote.propId === propId);
  const taken = [Vote_Position.For, Vote_Position.Against, Vote_Position.Abstain].flatMap((position) => {
    const count = of.filter((vote) => vote.position === position).length;
    return count ? [`${count} ${position.toLowerCase()}`] : [];
  });
  return taken.length ? taken.join(" · ") : "no votes";
};

/** Why a screening was not proposed: a 422 means its subject is not one of the topic's papers. */
export const proposeError = (error: unknown): string =>
  error instanceof ApiError && error.status === 422
    ? "This paper isn't part of this topic."
    : `The screening was not proposed: ${signedWriteError(error)}`;
