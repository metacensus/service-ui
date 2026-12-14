import { ApiError } from "@metacensus/library-api";

/** What a refusal says beyond its code: the route's `unimplemented`, the
 *  words for anything else, and what a submission lacks where the walk can
 *  work it out; and, where a route means more by them, its `not_member`,
 *  `invalid_content` and uncoded 404. */
export type RefusalWords = {
  unavailable: string;
  fallback: string;
  missing?: readonly string[];
  notMember?: string;
  invalidContent?: string;
  notFound?: string;
};

const detail = (error: string) => error.replace(/\.$/, "");

const FINAL = new Set([
  "not_member",
  "not_holder",
  "submitted",
  "incomplete",
  "reason_omitted",
  "guideline_invalid",
  "invalid_content",
]);

/** A failure whose code answers the same however often it is asked; the
 *  server codes its transient failures too (`internal`, `unavailable`). */
export const isRefusal = (error: unknown) =>
  error instanceof ApiError && FINAL.has(error.failure?.code ?? "");

/** A refusal, in words, from its `Failure.code`. */
export function refusal(error: unknown, { unavailable, fallback, missing = [], notMember, invalidContent, notFound }: RefusalWords): string {
  const failure = error instanceof ApiError ? error.failure : undefined;
  if (error instanceof ApiError && !failure && error.status === 404) return notFound ?? "This question no longer exists.";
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
      return invalidContent ?? "The question's methodology doesn't hold that answer. Reload and try again.";
  }
  return fallback;
}
