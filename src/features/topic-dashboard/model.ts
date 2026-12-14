import type { PaperRow } from "@/features/papers/data/papers";
import { byPaper, screeningOf } from "@/features/papers/model/screening";
import { Prop_Type, Vote_Position, type PropRecord, type VoteRecord } from "@metacensus/library-api";
import type { Meter } from "@metacensus/library-ui";
import type { ComponentProps } from "react";

/** The topic's scientific question: the one prop that frames it. */
export function questionOf(props: readonly PropRecord[]): PropRecord | null {
  return props.find((p) => p.type === Prop_Type.TopicQuestion) ?? null;
}

const positions = [
  { position: Vote_Position.For, label: "For", tone: "positive" },
  { position: Vote_Position.Against, label: "Against", tone: "problem" },
  { position: Vote_Position.Abstain, label: "Abstain", tone: "neutral" },
] as const;

/** A prop's standing votes as one meter per position, each out of them all; none with no votes. */
export function voteMeters(votes: readonly VoteRecord[]) {
  const standing = votes.filter((vote) => !vote.removal);
  return standing.length === 0
    ? []
    : positions.map(({ position, label, tone }) => {
        const value = standing.filter((vote) => vote.position === position).length;
        return {
          label,
          value,
          max: standing.length,
          valueText: `${value} of ${standing.length} ${standing.length === 1 ? "vote" : "votes"}`,
          tone,
        } satisfies ComponentProps<typeof Meter>;
      });
}

/** How many statements the dashboard previews. */
const STATEMENT_LIMIT = 3;

/** The statements the dashboard previews, oldest first so the order matches the seeded order. */
export function dashboardStatements(props: readonly PropRecord[], limit = STATEMENT_LIMIT): PropRecord[] {
  return props
    .filter((p) => p.type === Prop_Type.Statement)
    .sort((a, b) => new Date(a.recorded ?? 0).getTime() - new Date(b.recorded ?? 0).getTime())
    .slice(0, limit);
}

export type ActionItem = {
  kind: "Statement" | "Paper";
  /** The prop the item asks a vote on. */
  id: string;
  label: string;
  to: string;
};

export type ActionGroup = {
  category: string;
  items: ActionItem[];
};

/** What the user can act on in the topic, given the user's own votes, by category, in the order the card lists them; a category with nothing in it is left out. */
export function actionItems(
  topicId: string,
  props: readonly PropRecord[],
  myVotes: readonly VoteRecord[],
  papers: readonly PaperRow[],
  screening: readonly PropRecord[]
): ActionGroup[] {
  const voted = new Set(myVotes.filter((vote) => !vote.removal).map((vote) => vote.propId));
  const open = (prop: PropRecord) => !prop.removal && !voted.has(prop.id);
  const screenings = byPaper(screening);

  const groups: ActionGroup[] = [
    {
      category: "Vote on consensus statements",
      items: props
        .filter((p) => p.type === Prop_Type.Statement && open(p))
        .map((p) => ({ kind: "Statement", id: p.id, label: p.description, to: `/topics/${topicId}/topic-consensus-statements` })),
    },
    {
      category: "Screen papers",
      items: papers.flatMap((paper) =>
        (screenings.get(paper.id) ?? []).filter(open).flatMap((prop): ActionItem[] => {
          const screened = screeningOf(prop.type);
          return screened
            ? [{ kind: "Paper", id: prop.id, label: `${screened.label}: ${paper.publication.title}`, to: `/topics/${topicId}/topic-papers/${paper.id}` }]
            : [];
        })
      ),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}
