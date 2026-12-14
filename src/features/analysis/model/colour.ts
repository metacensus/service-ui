import type { Question } from "@metacensus/library-api";
import { categoriesOf } from "./evidenceQuestion";

/** Hue belongs to category alone: a state is its word and glyph in a neutral chip, and people carry no colour. Categories take library-ui's `--mc-series-*` scale, repeating past three; the category's name always sits beside its hue. */
export const CATEGORY_HUES = ["var(--mc-series-1)", "var(--mc-series-2)", "var(--mc-series-3)"] as const;

export const categoryHues = (questions: readonly Question[]): Map<string, string> =>
  new Map(categoriesOf(questions).map((c, i) => [c, CATEGORY_HUES[i % CATEGORY_HUES.length]!]));
