import type { Tone } from "@metacensus/library-ui";
import type { QuestionState } from "./evidenceQuestion";

/** A question's state is a StatusChip tone: no judgement yet, under way, done. */
export const stateTone: Record<QuestionState, Tone> = {
  unclaimed: "neutral",
  held: "progress",
  answered: "positive",
};

/** Categories take library-ui's series scale, which no tone draws from; the category's name always accompanies its hue. */
export const CATEGORY_HUES = ["var(--mc-series-1)", "var(--mc-series-2)", "var(--mc-series-3)"] as const;

/** The hue of the category at `index` among a topic's categories, the scale repeating past its end. */
export const categoryHue = (index: number): string => CATEGORY_HUES[index % CATEGORY_HUES.length]!;

/** Each category's hue, by its place in `categories`. */
export function categoryHues(categories: readonly string[]): Map<string, string> {
  return new Map(categories.map((c, i) => [c, categoryHue(i)]));
}
