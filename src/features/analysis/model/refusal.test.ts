import { ApiError } from "@metacensus/library-api";
import { codedFailure } from "@/test/codedFailure";
import { describe, expect, it } from "vitest";
import { HOLD_WORDS } from "../hooks/useEvidenceQuestions";
import { isRefusal, refusal } from "./refusal";

const words = { unavailable: "Not available yet.", fallback: "Try again." };

const refused = (status: number, code: string, error = "") =>
  codedFailure("POST", "/api/topic/t1/question/q1/grade", status, code, error);

describe("refusal", () => {
  it.each([
    [refused(503, "unavailable"), "Not available yet."],
    [refused(501, "unimplemented"), "Not available yet."],
    [refused(403, "not_member"), "Only the topic's members can answer this question."],
    [refused(403, "not_holder"), "Hold this question to answer it."],
    [refused(409, "submitted"), "You have submitted your review of this question, so it no longer changes."],
    [refused(400, "guideline_invalid"), "The guideline can't be saved as it is. Check its fields and try again."],
    [refused(422, "invalid_content"), "The question's methodology doesn't hold that answer. Reload and try again."],
  ])("words %s", (error, expected) => {
    expect(refusal(error, words)).toBe(expected);
  });

  it("words a route's own not_member, invalid_content and uncoded 404 where it gives them", () => {
    const own = { ...words, notMember: "Members only.", invalidContent: "Not on the scale.", notFound: "No such topic." };
    expect(refusal(refused(403, "not_member"), own)).toBe("Members only.");
    expect(refusal(refused(422, "invalid_content"), own)).toBe("Not on the scale.");
    expect(refusal(new ApiError("POST", "/api/topic/t1/prop", 404, ""), own)).toBe("No such topic.");
  });

  it("names what an incomplete submission lacks: as the route says, else as the walk works it out", () => {
    expect(refusal(refused(400, "incomplete", "the grade has no reason."), words)).toBe(
      "It can't be submitted yet: the grade has no reason.",
    );
    expect(refusal(refused(400, "incomplete"), { ...words, missing: ["Consistency"] })).toBe(
      "It can't be submitted yet. Still to give: Consistency.",
    );
    expect(refusal(refused(400, "incomplete"), words)).toBe(
      "It can't be submitted yet: it lacks the grade, a required answer or a required reason.",
    );
  });

  it("names the reason an answer omits, as the route says, else plainly", () => {
    expect(refusal(refused(400, "reason_omitted", "Sample size asks no reason"), words)).toBe(
      "This answer takes no reason: Sample size asks no reason.",
    );
    expect(refusal(refused(400, "reason_omitted"), words)).toBe("This answer takes no reason. Clear it and save again.");
  });

  it("says a question no longer exists on a 404 with no failure", () => {
    expect(refusal(new ApiError("POST", "/api/x", 404, "404 page not found"), words)).toBe(
      "This question no longer exists.",
    );
  });

  it("falls back for an unknown code, a refusal with no failure, and any other error", () => {
    expect(refusal(refused(400, "something_new"), words)).toBe("Try again.");
    expect(refusal(new ApiError("POST", "/api/x", 500, ""), words)).toBe("Try again.");
    expect(refusal(new Error("boom"), words)).toBe("Try again.");
  });

  it("words a hold's refusal in the hold's own words", () => {
    expect(refusal(refused(503, "unavailable"), HOLD_WORDS)).toBe("Claiming is not available yet.");
    expect(refusal(new Error("boom"), HOLD_WORDS)).toBe("We couldn't save that. Try again.");
  });
});

describe("isRefusal", () => {
  it("holds for a final code, and not for a transient or unserved one, or none", () => {
    expect(isRefusal(refused(403, "not_member"))).toBe(true);
    expect(isRefusal(refused(500, "internal"))).toBe(false);
    expect(isRefusal(refused(503, "unavailable"))).toBe(true);
    expect(isRefusal(new ApiError("GET", "/api/topic/t1/question", 404, ""))).toBe(false);
  });
});
