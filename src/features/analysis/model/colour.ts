/** Hue belongs to category alone: a state is its word and glyph in a neutral chip, and people carry no colour. Categories take library-ui's `--mc-series-*` scale; the category's name always sits beside its hue. */
export const CATEGORY_HUES = ["var(--mc-series-1)", "var(--mc-series-2)", "var(--mc-series-3)"] as const;

/** The hue of the category at `index` among a topic's categories, the scale repeating past its end. */
export const categoryHue = (index: number): string => CATEGORY_HUES[index % CATEGORY_HUES.length]!;

/** Each category's hue, by its place in `categories`. */
export function categoryHues(categories: readonly string[]): Map<string, string> {
  return new Map(categories.map((c, i) => [c, categoryHue(i)]));
}
