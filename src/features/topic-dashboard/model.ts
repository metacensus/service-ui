import { Prop_Type, type PropRecord } from "@metacensus/library-api";
import type { Paper } from "../../../types/Paper";

/** The topic's scientific question: the one prop that frames it. */
export function questionOf(props: readonly PropRecord[]): PropRecord | null {
  return props.find((p) => p.type === Prop_Type.TopicQuestion) ?? null;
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
  id: string;
  label: string;
};

export type ActionGroup = {
  category: string;
  items: ActionItem[];
};

/** What the user can act on in the topic, by category, in the order the card lists them; a category with nothing in it is left out. */
export function actionItems(
  props: readonly PropRecord[],
  myVotes: readonly string[],
  papers: readonly Paper[],
  userId: string | undefined
): ActionGroup[] {
  if (!userId) return [];
  const voted = new Set(myVotes);
  const paper = (p: Paper): ActionItem => ({ kind: "Paper", id: String(p.id), label: p.title });

  const groups: ActionGroup[] = [
    {
      category: "Vote on consensus statements",
      items: props
        .filter((p) => p.type === Prop_Type.Statement && !voted.has(p.id))
        .map((p) => ({ kind: "Statement", id: p.id, label: p.description })),
    },
    {
      category: "Vote on paper inclusions",
      items: papers
        .filter(
          (p) =>
            p.status === "Pending Approval" &&
            !p.paperApprovalsRejections?.some((r) => String(r.user?.id) === userId)
        )
        .map(paper),
    },
    {
      category: "Review data extractions",
      items: papers.filter((p) => p.status === "Pending Review" || p.status === "Being Reviewed").map(paper),
    },
  ];
  return groups.filter((group) => group.items.length > 0);
}
