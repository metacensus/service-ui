import { describe, expect, it } from "vitest";
import { formatOf } from "./counts";

describe("formatOf", () => {
  it.each([
    [80, 8_000, "80 of 8K", "80 of 8,000"],
    [3_000, 8_000, "3,000 of 8,000", "3,000 of 8,000"],
    [15, 34, "15 of 34", "15 of 34"],
    [0, 8_000, "0 of 8K", "0 of 8,000"],
    [1, 8_400, "1 of 8.4K", "1 of 8,400"],
    [999, 1_000, "999 of 1K", "999 of 1,000"],
    [12, 2_500_000, "12 of 2.5M", "12 of 2,500,000"],
    [7_999, 8_000, "7,999 of 8,000", "7,999 of 8,000"],
  ])("%i of %i reads %s", (count, total, text, exact) => {
    expect(formatOf(count, total)).toMatchObject({ text, exact });
  });

  it("marks only an abbreviated count", () => {
    expect(formatOf(80, 8_000).abbreviated).toBe(true);
    expect(formatOf(3_000, 8_000).abbreviated).toBe(false);
    expect(formatOf(15, 34).abbreviated).toBe(false);
  });

  it("never rounds a nonzero count to 0 or an incomplete one to the total", () => {
    for (const [count, total] of [[1, 1_000_000], [999, 999_999], [999, 1_049], [5, 8_049]] as const) {
      const [shownCount, , shownTotal] = formatOf(count, total).text.split(" ");
      expect(Number(shownCount.replaceAll(",", ""))).toBe(count);
      expect(shownTotal).not.toBe(shownCount);
    }
  });
});

describe("a total just under a unit's next step", () => {
  it("reads 1M, not 1000K", () => {
    expect(formatOf(80, 999_960).text).toBe("80 of 1M");
  });
});
