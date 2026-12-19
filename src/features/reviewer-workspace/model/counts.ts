import { fmt } from "./display";

/** "x of y" as shown, and as a screen reader reads it. */
export type OfCount = {
  text: string;
  /** Every number in full. */
  exact: string;
  abbreviated: boolean;
};

const UNITS = [
  { at: 1_000_000, suffix: "M" },
  { at: 1_000, suffix: "K" },
] as const;

/** The total in its nearest unit, one decimal at most: 8,049 reads "8K", 8,400 "8.4K". */
function abbreviate(total: number): string {
  const unit = UNITS.find(({ at }) => total >= at);
  if (!unit) return fmt(total);
  const scaled = Math.round((total / unit.at) * 10) / 10;
  // 999,960 rounds to 1,000K, which reads 1M.
  return scaled >= 1000 && unit.suffix === "K" ? "1M" : `${scaled}${unit.suffix}`;
}

/**
 * A count against its whole. A count that is small beside a total in thousands
 * reads "80 of 8K"; one in thousands itself reads in full, "3,000 of 8,000".
 * The count is never abbreviated, so a nonzero count never reads 0 and an
 * incomplete one never reads as the total.
 */
export function formatOf(count: number, total: number): OfCount {
  const exact = `${fmt(count)} of ${fmt(total)}`;
  if (count >= 1_000 || total < 1_000) return { text: exact, exact, abbreviated: false };
  return { text: `${fmt(count)} of ${abbreviate(total)}`, exact, abbreviated: true };
}
