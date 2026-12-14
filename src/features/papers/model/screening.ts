import { type PropRecord, Prop_Type, Vote_Position, type VoteRecord } from "@metacensus/library-api";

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
export const GATHERED = "Abstracts Gathered";

/** A paper's stage: the furthest screening proposed on it. */
export const stageOf = (props: readonly PropRecord[]): string =>
  [...SCREENINGS].reverse().find(({ type }) => props.some((prop) => prop.type === type))?.stage ?? GATHERED;

/** Each paper's screening props, by the paper they are about. */
export const byPaper = (props: readonly PropRecord[]): Map<string, PropRecord[]> => {
  const papers = new Map<string, PropRecord[]>();
  for (const prop of props) {
    const paperId = prop.subject?.paperId;
    if (paperId) papers.set(paperId, [...(papers.get(paperId) ?? []), prop]);
  }
  return papers;
};

/** A prop's votes counted by position: "For 2 · Against 0 · Abstain 1". */
export const tallyLine = (votes: readonly VoteRecord[], propId: string): string => {
  const of = votes.filter((vote) => vote.propId === propId);
  return [Vote_Position.For, Vote_Position.Against, Vote_Position.Abstain]
    .map((position) => `${position} ${of.filter((vote) => vote.position === position).length}`)
    .join(" · ");
};
