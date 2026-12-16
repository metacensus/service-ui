import type { ReviewUnit } from "../types";
import { isDecided, type RowReviewState } from "./rowStatus";

export type DecisionUnit = Pick<ReviewUnit, "id" | "paper_id" | "members" | "member_count">;

export type UnitProgress = {
  cleared: boolean;
  clearedMembers: number;
};

/** One judgment decides the whole task: every member is cleared once its item is approved or corrected. */
export function computeUnitProgress(unit: DecisionUnit, state: RowReviewState): UnitProgress {
  const cleared = unit.member_count > 0 && isDecided(state);
  return { cleared, clearedMembers: cleared ? unit.member_count : 0 };
}
