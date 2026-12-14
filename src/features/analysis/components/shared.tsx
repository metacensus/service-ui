import { StatusChip } from "@metacensus/library-ui";
import { stateTone } from "../model/colour";
import { stateLabel, type QuestionState } from "../model/evidenceQuestion";

/** A member as the views name them. People carry no colour. */
export type Person = { id: string; name: string };

export const referenceCount = (n: number) => `${n} ${n === 1 ? "reference" : "references"}`;

export const StateChip = ({ state }: { state: QuestionState }) => (
  <StatusChip tone={stateTone[state]}>{stateLabel[state]}</StatusChip>
);

/** A category's name beside its hue; the hue never stands alone. */
export const CategoryMark = ({ category, hue }: { category: string; hue: string }) => (
  <span className="inline-flex items-center gap-1.5">
    <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: hue }} />
    {category}
  </span>
);

/** The reason a claim is not offered yet. */
export const CLAIM_REASON = "Claiming opens when the review's routes are served.";
