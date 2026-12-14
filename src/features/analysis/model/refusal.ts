import { ApiError } from "@metacensus/library-api";

/** What a refusal says beyond its code: the route's `unimplemented`, the
 *  words for anything else, what a submission lacks where the walk can work
 *  it out, and a read's own words for `not_member`. */
export type RefusalWords = {
  unavailable: string;
  fallback: string;
  missing?: readonly string[];
  notMember?: string;
};

const detail = (error: string) => error.replace(/\.$/, "");

/** The route refused the caller, so trying again changes nothing. */
export const refused = (error: unknown) =>
  error instanceof ApiError && !!error.failure && error.failure.code !== "unimplemented";

/** A refusal, in words, from its `Failure.code`. */
export function refusal(error: unknown, { unavailable, fallback, missing = [], notMember }: RefusalWords): string {
  const failure = error instanceof ApiError ? error.failure : undefined;
  if (error instanceof ApiError && !failure && error.status === 404) return "This question no longer exists.";
  switch (failure?.code) {
    case "unimplemented":
      return unavailable;
    case "not_member":
      return notMember ?? "Only the topic's members can answer this question.";
    case "not_holder":
      return "Hold this question to answer it.";
    case "submitted":
      return "You have submitted your review of this question, so it no longer changes.";
    case "incomplete":
      if (failure.error) return `It can't be submitted yet: ${detail(failure.error)}.`;
      return missing.length > 0
        ? `It can't be submitted yet. Still to give: ${missing.join(", ")}.`
        : "It can't be submitted yet: it lacks the grade, a required answer or a required reason.";
    case "reason_omitted":
      return failure.error
        ? `This answer takes no reason: ${detail(failure.error)}.`
        : "This answer takes no reason. Clear it and save again.";
    case "guideline_invalid":
      return "The guideline can't be saved as it is. Check its fields and try again.";
    case "invalid_content":
      return "The question's methodology doesn't hold that answer. Reload and try again.";
  }
  return fallback;
}
