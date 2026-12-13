import { describe, expect, it } from "vitest";
import type { Publication } from "@metacensus/library-api";
import type { Paper } from "../../types/Paper";
import { papersReviewStatus, type PapersReview } from "./usePaperReviewProgress";

// The hook's per-paper reads take the legacy Paper and the contract's Publication alike.
type Args = Parameters<PapersReview["progressFor"] | PapersReview["isAdjudicated"]>[0];
type Satisfies = [Paper, Publication] extends [Args, Args] ? true : never;
const _bothCarryAPmid: Satisfies = true;
void _bothCarryAPmid;

describe("papersReviewStatus", () => {
  it("is loading while the index, actions or seed is pending, so seeded papers never flash unreviewed", () => {
    expect(papersReviewStatus({ hasRun: true, failed: false, pending: true })).toBe("loading");
  });

  it("is ready once everything has settled", () => {
    expect(papersReviewStatus({ hasRun: true, failed: false, pending: false })).toBe("ready");
  });

  it("is unavailable without a run or after a failed read, even while something is pending", () => {
    expect(papersReviewStatus({ hasRun: false, failed: false, pending: true })).toBe("unavailable");
    expect(papersReviewStatus({ hasRun: true, failed: true, pending: true })).toBe("unavailable");
  });
});
