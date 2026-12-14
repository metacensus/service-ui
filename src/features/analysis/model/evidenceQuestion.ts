/** One member's hold on an evidence question: held while open, answered once their overall answer is in. */
export type Holder = { userId: string; answered: boolean };

/** An evidence question of a topic, shaped like the record the review's route will serve. */
export type EvidenceQuestion = {
  id: string;
  text: string;
  category: string;
  /** The papers it rests on, as `ListPapers`'s `paperId`. */
  paperIds: readonly string[];
  /** Several members may hold one question. */
  holders: readonly Holder[];
};

export type QuestionState = "unclaimed" | "held" | "answered";

export const QUESTION_STATES: readonly QuestionState[] = ["unclaimed", "held", "answered"];

export const stateLabel: Record<QuestionState, string> = {
  unclaimed: "Unclaimed",
  held: "Held",
  answered: "Answered",
};

const holderState = (h: Holder): QuestionState => (h.answered ? "answered" : "held");

export function stateOf(q: EvidenceQuestion): QuestionState {
  if (q.holders.length === 0) return "unclaimed";
  return q.holders.every((h) => h.answered) ? "answered" : "held";
}

/** The question as one member holds it; `undefined` when they hold none of it. */
export function stateFor(q: EvidenceQuestion, userId: string | undefined): QuestionState | undefined {
  const holder = q.holders.find((h) => h.userId === userId);
  return holder && holderState(holder);
}

/** A member's questions as they hold them, open and answered apart; every holder keeps their own. */
export function heldBy(questions: readonly EvidenceQuestion[], userId: string | undefined) {
  const mine = questions.flatMap((q) => {
    const state = stateFor(q, userId);
    return state ? [{ q, state }] : [];
  });
  return {
    open: mine.filter((m) => m.state === "held").map((m) => m.q),
    answered: mine.filter((m) => m.state === "answered").map((m) => m.q),
  };
}

/** Where a question's walk opens for a member: its first paper, or its overall answer once theirs is in or there is no paper. */
export type WalkStart = { to: "paper"; paperId: string } | { to: "answer" };

export function walkStart(q: EvidenceQuestion, userId: string | undefined): WalkStart {
  const [first] = q.paperIds;
  return first === undefined || stateFor(q, userId) === "answered" ? { to: "answer" } : { to: "paper", paperId: first };
}

export const categoriesOf = (questions: readonly EvidenceQuestion[]): string[] => [
  ...new Set(questions.map((q) => q.category)),
];

export function groupBy<K extends string>(
  questions: readonly EvidenceQuestion[],
  keys: readonly K[],
  keyOf: (q: EvidenceQuestion) => K,
): Record<K, EvidenceQuestion[]> {
  const groups = Object.fromEntries(keys.map((k) => [k, [] as EvidenceQuestion[]])) as Record<K, EvidenceQuestion[]>;
  for (const q of questions) groups[keyOf(q)].push(q);
  return groups;
}
