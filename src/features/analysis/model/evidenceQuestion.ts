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

/** Unclaimed with no holder, answered once every holder has answered, held otherwise. */
export function stateOf(q: EvidenceQuestion): QuestionState {
  if (q.holders.length === 0) return "unclaimed";
  return q.holders.every((h) => h.answered) ? "answered" : "held";
}

/** The question as one member holds it; `undefined` when they hold none of it. */
export function stateFor(q: EvidenceQuestion, userId: string | undefined): QuestionState | undefined {
  const holder = q.holders.find((h) => h.userId === userId);
  return holder ? (holder.answered ? "answered" : "held") : undefined;
}

/** Categories in first-seen order, each once. */
export function categoriesOf(questions: readonly EvidenceQuestion[]): string[] {
  return [...new Set(questions.map((q) => q.category))];
}

export function groupBy<K extends string>(
  questions: readonly EvidenceQuestion[],
  keys: readonly K[],
  keyOf: (q: EvidenceQuestion) => K,
): Record<K, EvidenceQuestion[]> {
  const groups = Object.fromEntries(keys.map((k) => [k, [] as EvidenceQuestion[]])) as Record<K, EvidenceQuestion[]>;
  for (const q of questions) groups[keyOf(q)].push(q);
  return groups;
}
